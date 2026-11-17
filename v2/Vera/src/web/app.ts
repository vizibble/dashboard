import express, { type ErrorRequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { timingSafeEqual } from 'node:crypto';

import { env, urls } from '@/core/config';
import { logger, withLogContext } from '@/core/logger';
import { snapshot } from '@/core/stats';
import type { McpDeps } from '@/mcp/server';
import { mcpRouter } from '@/mcp/transport';
import { circuitState } from '@/upstream/client';

export function createApp(deps: McpDeps) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers: Vera serves JSON only, never HTML.
  app.use((_req, res, next) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('x-frame-options', 'DENY');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
    if (env().NODE_ENV === 'production')
      res.setHeader('strict-transport-security', 'max-age=63072000; includeSubDomains');
    next();
  });

  // Request and correlation ids on every log line and every call to the main API.
  // Caller-supplied ids are accepted only in a safe shape (no log or header injection).
  const safeId = (value: string | undefined) =>
    value && /^[A-Za-z0-9._:-]{1,100}$/.test(value) ? value : undefined;
  app.use((req, res, next) => {
    const requestId = safeId(req.get('x-request-id')) ?? crypto.randomUUID();
    res.setHeader('x-request-id', requestId);
    withLogContext(
      {
        requestId,
        correlationId: safeId(req.get('x-correlation-id')) ?? requestId,
        channel: 'system',
      },
      next,
    );
  });

  app.use(express.json({ limit: '256kb' }));
  app.use(
    '/mcp',
    // Per token once authenticated, per IP before that. Each instance counts for itself.
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      // The token's signature tail identifies one token without storing it.
      keyGenerator: (req) => req.get('authorization')?.slice(-32) ?? ipKeyGenerator(req.ip ?? ''),
    }),
    // A per-IP ceiling too, so rotating junk tokens can't bypass the per-token limit.
    rateLimit({
      windowMs: 60_000,
      limit: 600,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      keyGenerator: (req) => ipKeyGenerator(req.ip ?? ''),
    }),
  );
  app.use(mcpRouter(deps));

  // Public callers (load balancers) only learn up/down; details need HEALTH_TOKEN.
  app.get('/health', async (req, res) => {
    const mainApi = await mainApiStatus();
    const healthy = mainApi === 'ok';
    res.status(healthy ? 200 : 503);
    if (!isOperator(req.get('authorization'))) {
      res.json({ status: healthy ? 'ok' : 'degraded' });
      return;
    }
    res.json({
      status: healthy ? 'ok' : 'degraded',
      main_api: mainApi,
      main_api_circuit: circuitState(),
      stats: snapshot(),
    });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    logger.error('Unhandled request error', { error });
    res.status(500).json({ error: 'Internal server error' });
  };
  app.use(errorHandler);
  return app;
}

function isOperator(header: string | undefined) {
  const expected = env().HEALTH_TOKEN;
  if (!expected || !header?.startsWith('Bearer ')) return false;
  const given = Buffer.from(header.slice(7));
  const wanted = Buffer.from(expected);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** Vera has no database; it is healthy when it can reach the main server's signing keys. */
async function mainApiStatus() {
  try {
    const response = await fetch(urls().jwksUrl, {
      signal: AbortSignal.timeout(3000),
    });
    return response.ok ? 'ok' : `status ${response.status}`;
  } catch {
    return 'unreachable';
  }
}
