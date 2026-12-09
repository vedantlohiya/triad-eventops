import { GoogleGenAI, Schema, ThinkingLevel } from '@google/genai';

export const GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const GEMINI_FALLBACK_MODEL = 'gemini-4-hydrogen';

export interface StructuredJsonRequest {
  systemInstruction: string;
  prompt: string;
  responseSchema: Schema;
  thinkingLevel?: ThinkingLevel;
  timeoutMs?: number;
}

export interface GeminiRunner {
  model: string;
  generateStructuredJson(request: StructuredJsonRequest): Promise<unknown>;
}

export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 502, code = 'GEMINI_ERROR') {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'Server Gemini credentials are not configured. Set GEMINI_API_KEY in Settings > Secrets.',
      503,
      'MISSING_CREDENTIALS'
    );
  }
  return key;
}

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

function getSharedGenAIClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (cachedClient && cachedApiKey === apiKey) {
    return cachedClient;
  }
  cachedApiKey = apiKey;
  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedClient;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new GeminiServiceError(
          `${label} timed out after ${Math.round(timeoutMs / 1000)} seconds. Please retry.`,
          504,
          'TIMEOUT'
        )
      );
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function extractErrorDetails(err: unknown): {
  status: number;
  message: string;
  retryable: boolean;
  code: string;
} {
  if (err instanceof GeminiServiceError) {
    return {
      status: err.statusCode,
      message: err.message,
      retryable:
        err.code === 'RATE_LIMITED' ||
        err.code === 'TRANSIENT' ||
        err.code === 'TIMEOUT' ||
        err.code === 'MALFORMED_RESPONSE',
      code: err.code,
    };
  }

  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();

  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('rate limit')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again.',
      retryable: true,
      code: 'RATE_LIMITED',
    };
  }

  if (
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key')
  ) {
    return {
      status: 403,
      message: 'Gemini API key was rejected. Verify GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
      code: 'INVALID_CREDENTIALS',
    };
  }

  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 502,
      message: `Configured Gemini model (${GEMINI_MODEL}) was not found by the upstream API.`,
      retryable: true,
      code: 'MODEL_NOT_FOUND',
    };
  }

  if (
    lower.includes('503') ||
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('504') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed') ||
    lower.includes('socket')
  ) {
    return {
      status: 503,
      message: 'Gemini upstream service is temporarily unavailable. Please retry.',
      retryable: true,
      code: 'TRANSIENT',
    };
  }

  return {
    status: 502,
    message: 'Upstream AI generation failed. Please try generating the plan again.',
    retryable: true,
    code: 'UPSTREAM_ERROR',
  };
}

function parseJsonSafely(rawText: string | undefined): unknown {
  if (!rawText || !rawText.trim()) {
    throw new GeminiServiceError(
      'AI agent returned an empty response payload.',
      502,
      'MALFORMED_RESPONSE'
    );
  }

  const trimmed = rawText.trim();
  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {
        // Fall through to structured error
      }
    }
    throw new GeminiServiceError(
      'AI agent returned malformed JSON that could not be parsed.',
      502,
      'MALFORMED_RESPONSE'
    );
  }
}

function getEffectiveThinkingLevel(
  model: string,
  requested?: ThinkingLevel
): ThinkingLevel | undefined {
  if (!requested) {
    return model === 'gemini-3.1-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
  }
  // gemini-4-hydrogen does not support ThinkingLevel.MINIMAL (returns 400); upgrade to LOW
  if (model === 'gemini-4-hydrogen' && requested === ThinkingLevel.MINIMAL) {
    return ThinkingLevel.LOW;
  }
  // gemini-3.1-flash-lite does not support ThinkingLevel.XHIGH
  if (model === 'gemini-3.1-flash-lite' && requested === ThinkingLevel.XHIGH) {
    return ThinkingLevel.HIGH;
  }
  return requested;
}

export function createLiveGeminiRunner(): GeminiRunner {
  return {
    model: GEMINI_MODEL,
    async generateStructuredJson(request: StructuredJsonRequest): Promise<unknown> {
      const ai = getSharedGenAIClient();
      const timeoutMs = request.timeoutMs ?? 28_000;

      const attemptPlan: Array<{ model: string; backoffMs: number }> = [
        { model: GEMINI_MODEL, backoffMs: 450 },
        { model: GEMINI_MODEL, backoffMs: 900 },
        { model: GEMINI_FALLBACK_MODEL, backoffMs: 800 },
        { model: GEMINI_FALLBACK_MODEL, backoffMs: 0 },
      ];

      let lastError: unknown;

      for (let i = 0; i < attemptPlan.length; i++) {
        const { model, backoffMs } = attemptPlan[i];
        const thinkingLevel = getEffectiveThinkingLevel(model, request.thinkingLevel);

        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents: request.prompt,
              config: {
                systemInstruction: request.systemInstruction,
                responseMimeType: 'application/json',
                responseSchema: request.responseSchema,
                ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
              },
            }),
            timeoutMs,
            `Gemini agent execution (${model})`
          );

          return parseJsonSafely(response.text);
        } catch (err) {
          lastError = err;
          const details = extractErrorDetails(err);
          console.warn(
            `[TRIAD Gemini] Attempt ${i + 1}/${attemptPlan.length} failed on ${model} (${details.code}, HTTP ${details.status})`
          );

          if (!details.retryable || i === attemptPlan.length - 1) {
            throw new GeminiServiceError(details.message, details.status, details.code);
          }

          if (backoffMs > 0) {
            const jitter = Math.floor(Math.random() * 200);
            await new Promise((resolve) => setTimeout(resolve, backoffMs + jitter));
          }
        }
      }

      const fallback = extractErrorDetails(lastError);
      throw new GeminiServiceError(fallback.message, fallback.status, fallback.code);
    },
  };
}
