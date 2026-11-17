import { ApiError } from '@/lib/core/http';
import type { ErrorRequestHandler } from 'express';

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const { type, code } = (err ?? {}) as { type?: unknown; code?: unknown };

  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message });
  }

  if (type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  if (code === '23505') {
    return res.status(409).json({ error: 'A record with these values already exists' });
  }

  if (code === '23503') {
    return res.status(409).json({ error: 'The record is still referenced' });
  }

  if (code === '23514') {
    return res.status(400).json({ error: 'The record violates a data constraint' });
  }

  if (code === '22003') {
    return res.status(400).json({ error: 'Numeric value is out of range' });
  }

  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
};
