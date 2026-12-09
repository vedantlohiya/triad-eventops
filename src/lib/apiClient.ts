import {
  EventInput,
  EventPlanSession,
  ExecutionEvent,
  StressTestScenario,
} from '../shared/types.ts';

export interface StreamPlanCallbacks {
  onEvent: (event: ExecutionEvent) => void;
  onComplete: (session: EventPlanSession) => void;
  onError: (message: string, code?: string) => void;
}

async function parseErrorResponse(response: Response): Promise<{ message: string; code?: string }> {
  let message = `Request failed (HTTP ${response.status}).`;
  let code: string | undefined;
  try {
    const payload = await response.json();
    if (typeof payload?.error === 'string') {
      message = payload.error;
    }
    if (Array.isArray(payload?.details) && payload.details.length > 0) {
      message = payload.details.map((d: { message: string }) => d.message).join(' ');
    }
    if (typeof payload?.code === 'string') {
      code = payload.code;
    }
  } catch {
    // Fallback to HTTP status message
  }
  return { message, code };
}

async function runJsonFallback(
  jsonUrl: string,
  body: unknown,
  callbacks: StreamPlanCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch(jsonUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const { message, code } = await parseErrorResponse(response);
    callbacks.onError(message, code);
    return;
  }

  const data = await response.json();
  if (data?.session) {
    callbacks.onComplete(data.session as EventPlanSession);
    return;
  }

  callbacks.onError('Server returned an unexpected response payload.', 'INVALID_RESPONSE');
}

async function consumeSseEndpoint(
  streamUrl: string,
  jsonFallbackUrl: string,
  body: unknown,
  callbacks: StreamPlanCallbacks,
  signal?: AbortSignal
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(streamUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      callbacks.onError('Execution cancelled.', 'ABORTED');
      return;
    }
    callbacks.onError(
      err instanceof Error ? err.message : 'Unable to reach the TRIAD backend server.',
      'NETWORK_ERROR'
    );
    return;
  }

  if (!response.ok) {
    const { message, code } = await parseErrorResponse(response);
    callbacks.onError(message, code);
    return;
  }

  if (!response.body) {
    await runJsonFallback(jsonFallbackUrl, body, callbacks, signal);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let receivedComplete = false;
  let receivedError = false;

  const processBlock = (rawBlock: string) => {
    const lines = rawBlock.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n');

    try {
      const parsed = JSON.parse(rawData);
      if (eventName === 'execution_event') {
        callbacks.onEvent(parsed as ExecutionEvent);
      } else if (eventName === 'session_complete' && parsed?.session) {
        receivedComplete = true;
        callbacks.onComplete(parsed.session as EventPlanSession);
      } else if (eventName === 'pipeline_error') {
        receivedError = true;
        callbacks.onError(
          typeof parsed?.error === 'string'
            ? parsed.error
            : 'Event planning pipeline encountered an error.',
          typeof parsed?.code === 'string' ? parsed.code : undefined
        );
      }
    } catch {
      // Ignore malformed SSE chunk
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() ?? '';

      for (const block of parts) {
        if (block.trim()) {
          processBlock(block);
        }
      }
    }

    if (buffer.trim()) {
      processBlock(buffer);
    }

    if (!receivedComplete && !receivedError) {
      // If a proxy closed the SSE stream early, fall back transparently to the JSON endpoint
      if (!signal?.aborted) {
        await runJsonFallback(jsonFallbackUrl, body, callbacks, signal);
      } else {
        callbacks.onError('Execution cancelled.', 'ABORTED');
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      callbacks.onError('Execution cancelled.', 'ABORTED');
      return;
    }
    callbacks.onError(
      err instanceof Error ? err.message : 'Network connection lost during execution.',
      'NETWORK_ERROR'
    );
  }
}

export async function generateEventPlanStream(
  input: EventInput,
  callbacks: StreamPlanCallbacks,
  signal?: AbortSignal
): Promise<void> {
  return consumeSseEndpoint(
    '/api/events/plan/stream',
    '/api/events/plan',
    input,
    callbacks,
    signal
  );
}

export async function runStressTestStream(
  session: EventPlanSession,
  scenario: StressTestScenario,
  callbacks: StreamPlanCallbacks,
  signal?: AbortSignal
): Promise<void> {
  return consumeSseEndpoint(
    '/api/events/stress-test/stream',
    '/api/events/stress-test',
    { session, scenario },
    callbacks,
    signal
  );
}
