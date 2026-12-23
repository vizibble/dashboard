import type { Request, Response } from 'express';
import { z } from 'zod';

import { logger } from '@/lib/core/logger';

/** An error with an HTTP status; the error handler sends its message to the client. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function snakeCase(key: string): string {
  return key
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase();
}

function isPlainObject(value: object): boolean {
  const prototype = Object.getPrototypeOf(value) as unknown;

  return prototype === Object.prototype || prototype === null;
}

export function serialize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(serialize);
  }

  if (value instanceof Date) {
    return value;
  }

  if (value && typeof value === 'object' && isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [snakeCase(key), serialize(entry)]),
    );
  }

  return value;
}

/**
 * Sends `{ data }` in the API's snake_case shape. The shared response schema is required so
 * invalid payloads fail loudly instead of being sent as successful responses.
 */
export function sendData(res: Response, value: unknown, status: number, schema: z.ZodType) {
  const data = serialize(value);

  const result = schema.safeParse(data);

  if (!result.success) {
    logger.error('Response violates the API contract', { issues: result.error.issues });
    throw new ApiError(500, 'Something went wrong on our side. Please try again.');
  }

  return res.status(status).json({ data: result.data });
}

export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0]?.message ?? 'Invalid request');
  }

  return result.data;
}

export function uuidParam(value: string | string[] | undefined, name: string): string {
  const result = z.uuid().safeParse(typeof value === 'string' ? value : undefined);

  if (!result.success) {
    throw new ApiError(400, `Invalid ${name}.`);
  }

  return result.data;
}

export function textParam(value: string | string[] | undefined, name: string): string {
  if (typeof value !== 'string') {
    throw new ApiError(400, `Invalid ${name}.`);
  }

  const trimmed = value.trim();

  if (!trimmed || trimmed.length > 255) {
    throw new ApiError(400, `Invalid ${name}.`);
  }

  return trimmed;
}

export function body(req: Request): unknown {
  return req.body;
}

/** True when Postgres rejected a duplicate value. Drizzle wraps the error, so check the cause too. */
export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  return ('code' in error && error.code === '23505') || ('cause' in error && isUniqueViolation(error.cause));
}
