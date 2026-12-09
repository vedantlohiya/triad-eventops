import express, { Express, NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import {
  EventInputSchema,
  EventPlanSession,
  StressTestRequestSchema,
} from '../src/shared/types.ts';
import { GEMINI_MODEL, GeminiRunner, GeminiServiceError } from './geminiClient.ts';
import { orchestrateEventPlan, runStressTestSimulation } from './orchestrator.ts';

export interface CreateApiAppOptions {
  runner?: GeminiRunner;
  disableRateLimit?: boolean;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ||
      req.ip ||
      'unknown';

    const now = Date.now();
    const existing = buckets.get(ip);

    if (!existing || now > existing.resetAt) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many event planning requests. Please wait before submitting another request.',
        code: 'RATE_LIMIT_EXCEEDED',
        retry_after_seconds: retryAfterSec,
      });
      return;
    }

    existing.count += 1;
    next();
  };
}

function formatZodIssues(err: ZodError) {
  return err.issues.map((issue) => ({
    field: issue.path.join('.') || 'input',
    message: issue.message,
  }));
}

function writeSseEvent(res: Response, eventName: string, payload: unknown) {
  if (res.writableEnded) return;
  res.write(`event: ${eventName}\n`);
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function startSseHeartbeat(res: Response, isDisconnected: () => boolean): NodeJS.Timeout {
  if (!res.writableEnded && !isDisconnected()) {
    res.write(': connected\n\n');
  }
  return setInterval(() => {
    if (!res.writableEnded && !isDisconnected()) {
      res.write(': keepalive\n\n');
    }
  }, 4_000);
}

export function createApiApp(options: CreateApiAppOptions = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '250kb' }));

  const rateLimiter = options.disableRateLimit
    ? (_req: Request, _res: Response, next: NextFunction) => next()
    : createRateLimiter(40, 10 * 60 * 1000);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'TRIAD — EventOps Intelligence',
      model: options.runner?.model ?? GEMINI_MODEL,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/events/plan', rateLimiter, async (req, res) => {
    const parsed = EventInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid event planning input.',
        code: 'INVALID_INPUT',
        details: formatZodIssues(parsed.error),
      });
      return;
    }

    try {
      const session = await orchestrateEventPlan(parsed.data, {
        runner: options.runner,
      });
      res.status(200).json({ session });
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
        });
        return;
      }

      res.status(500).json({
        error: 'An unexpected error occurred while orchestrating the event plan.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.post('/api/events/plan/stream', rateLimiter, async (req, res) => {
    const parsed = EventInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid event planning input.',
        code: 'INVALID_INPUT',
        details: formatZodIssues(parsed.error),
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientDisconnected = false;
    const heartbeat = startSseHeartbeat(res, () => clientDisconnected);

    res.on('close', () => {
      clearInterval(heartbeat);
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    try {
      const session = await orchestrateEventPlan(parsed.data, {
        runner: options.runner,
        onEvent: (executionEvent) => {
          if (!clientDisconnected) {
            writeSseEvent(res, 'execution_event', executionEvent);
          }
        },
      });

      if (!clientDisconnected) {
        writeSseEvent(res, 'session_complete', { session });
        res.end();
      }
    } catch (err) {
      const errorPayload =
        err instanceof GeminiServiceError
          ? { error: err.message, code: err.code, status: err.statusCode }
          : {
              error: 'An unexpected error occurred while orchestrating the event plan.',
              code: 'INTERNAL_ERROR',
              status: 500,
            };

      if (!clientDisconnected) {
        writeSseEvent(res, 'pipeline_error', errorPayload);
        res.end();
      }
    } finally {
      clearInterval(heartbeat);
    }
  });

  app.post('/api/events/stress-test', rateLimiter, async (req, res) => {
    const parsed = StressTestRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid stress-test simulation payload.',
        code: 'INVALID_INPUT',
        details: formatZodIssues(parsed.error),
      });
      return;
    }

    try {
      const updatedSession = await runStressTestSimulation({
        session: parsed.data.session as EventPlanSession,
        scenario: parsed.data.scenario,
        options: { runner: options.runner },
      });
      res.status(200).json({ session: updatedSession });
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
        });
        return;
      }
      res.status(500).json({
        error: 'An unexpected error occurred while running the disruption stress test.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.post('/api/events/stress-test/stream', rateLimiter, async (req, res) => {
    const parsed = StressTestRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid stress-test simulation payload.',
        code: 'INVALID_INPUT',
        details: formatZodIssues(parsed.error),
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientDisconnected = false;
    const heartbeat = startSseHeartbeat(res, () => clientDisconnected);

    res.on('close', () => {
      clearInterval(heartbeat);
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    try {
      const updatedSession = await runStressTestSimulation({
        session: parsed.data.session as EventPlanSession,
        scenario: parsed.data.scenario,
        options: {
          runner: options.runner,
          onEvent: (executionEvent) => {
            if (!clientDisconnected) {
              writeSseEvent(res, 'execution_event', executionEvent);
            }
          },
        },
      });

      if (!clientDisconnected) {
        writeSseEvent(res, 'session_complete', { session: updatedSession });
        res.end();
      }
    } catch (err) {
      const errorPayload =
        err instanceof GeminiServiceError
          ? { error: err.message, code: err.code, status: err.statusCode }
          : {
              error: 'An unexpected error occurred while running the disruption stress test.',
              code: 'INTERNAL_ERROR',
              status: 500,
            };

      if (!clientDisconnected) {
        writeSseEvent(res, 'pipeline_error', errorPayload);
        res.end();
      }
    } finally {
      clearInterval(heartbeat);
    }
  });

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({
        error: 'Request body must be valid JSON.',
        code: 'MALFORMED_JSON',
      });
      return;
    }
    next(err);
  });

  return app;
}
