import { rateLimit, type Options } from 'express-rate-limit';
import { Redis } from 'ioredis';
import { RedisStore, type RedisReply } from 'rate-limit-redis';

import { env } from '@/lib/config/env';
import { hashKey } from '@/lib/core/keys';
import { logger } from '@/lib/core/logger';
import { currentUserId } from '@/middleware/require-user';

// Its own connection: commands must fail quickly when Redis is down, not queue like BullMQ's.
const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1 });

redis.on('error', (error: Error) => logger.warn('Rate limit Redis connection error', { error }));

/**
 * A limiter whose counts live in Redis, so they survive restarts and are shared between API
 * instances. If Redis is down, requests are let through. Each limiter needs its own name.
 */
export function createLimiter(name: string, options: Partial<Options>) {
  const store = new RedisStore({
    prefix: `rate-limit:${name}:`,
    sendCommand: (command: string, ...args: string[]) => redis.call(command, ...args) as Promise<RedisReply>,
  });

  const limiter = rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    passOnStoreError: true,
    message: { error: 'Too many requests. Please wait a while and try again.' },
    store,
    ...options,
  });

  // The store loads its scripts straight away and reloads them on first use if that failed.
  // Without a handler, a Redis outage at startup would end the process.
  for (const script of [store.incrementScriptSha, store.getScriptSha]) {
    script.catch(() => {});
  }

  return limiter;
}

// Telemetry: each device has its own budget, because a whole factory can share one IP address.
// The wider per-IP limit stops someone guessing keys.
export const ingestIpLimit = createLimiter('ingest-ip', { windowMs: 60_000, limit: 3000 });

export const ingestDeviceLimit = createLimiter('ingest-device', {
  windowMs: 60_000,
  limit: 120,
  keyGenerator: (req) => hashKey(req.get('x-device-key') ?? ''),
});

/** Buttons that send email, counted per person. Mount after requireUser. */
export const emailSendLimit = createLimiter('email-send', {
  windowMs: 60 * 60_000,
  limit: 10,
  keyGenerator: (req) => currentUserId(req),
  message: { error: 'You have sent a lot of emails. Please try again in an hour.' },
});
