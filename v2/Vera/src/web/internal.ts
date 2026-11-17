import express, { type ErrorRequestHandler } from 'express';

import { logger, withLogContext } from '@/core/logger';
import type { McpDeps } from '@/mcp/server';
import { internalMcpRouter } from '@/mcp/transport';

/**
 * The internal listener: only the MCP endpoint used by the main server's WhatsApp assistant.
 * It is not published or proxied. Public traffic never reaches this app.
 */
export function createInternalApp(deps: McpDeps) {
  const app = express();
  app.disable('x-powered-by');

  // Same safe request and correlation ids as the public app (no log or header injection).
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
  app.use(internalMcpRouter(deps));
  app.get('/health', (_req, res) => void res.json({ status: 'ok' }));
  app.use((_req, res) => void res.status(404).json({ error: 'Not found' }));

  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    logger.error('Unhandled request error', { error });
    res.status(500).json({ error: 'Internal server error' });
  };
  app.use(errorHandler);
  return app;
}
