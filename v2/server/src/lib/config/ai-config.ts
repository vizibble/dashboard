import { env as server } from '@/lib/config/env';

export { createRedisConnection, redis as sharedRedis } from '@/lib/core/redis';

/**
 * Settings for the WhatsApp assistant, derived from the server's own configuration (see
 * `AI_INTEGRATIONS` in lib/config/env.ts). Everything beyond AI_INTEGRATIONS_ENABLED is optional, so
 * switching AI on can never stop the server from starting.
 */

const optional = (key: string) => process.env[key]?.trim() || undefined;

function getEnvOrThrow(key: string): string {
  const value = process.env[key]?.trim();

  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

function requiredPositiveInt(key: string, min: number, max: number) {
  const value = process.env[key]?.trim();

  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${key} must be an integer between ${min} and ${max}`);
  }

  return parsed;
}

function build() {
  const ai = server.AI_INTEGRATIONS;

  if (!ai.enabled) {
    throw new Error('AI integrations are disabled');
  }
  // The integration API of this same server. In a container stack the worker is a separate
  // process, so AI_API_URL must point at the API service instead of loopback.
  const apiUrl = getEnvOrThrow('AI_API_URL').replace(/\/+$/, '');

  return {
    NODE_ENV: server.NODE_ENV,
    /** Vera's internal address (the MCP server the assistant talks to) and the shared secret. */
    VERA_INTERNAL_URL: ai.veraUrl,
    VIZIBBLE_SERVICE_TOKEN: ai.serviceToken,
    VIZIBBLE_API_URL: apiUrl,
    VERA_ENCRYPTION_KEY: ai.encryptionKey,
    AI_MODEL: getEnvOrThrow('AI_MODEL'),
    /** Optional cheaper model for short messages. When unset, every message uses AI_MODEL. */
    AI_MODEL_FAST: optional('AI_MODEL_FAST'),
    /** Speech-to-text model for voice notes. When unset, voice notes are turned down. */
    AI_TRANSCRIBE_MODEL: optional('AI_TRANSCRIBE_MODEL'),
    OPENAI_API_KEY: ai.whatsapp.enabled ? ai.whatsapp.openaiApiKey : undefined,
    WHATSAPP_PHONE_NUMBER_ID: ai.whatsapp.enabled ? ai.whatsapp.phoneNumberId : '',
    WHATSAPP_ACCESS_TOKEN: ai.whatsapp.enabled ? ai.whatsapp.accessToken : '',
    WHATSAPP_GRAPH_URL: getEnvOrThrow('WHATSAPP_GRAPH_URL'),
    /** Hard ceiling on one assistant run (model + tools), in milliseconds. */
    AGENT_TIMEOUT_MS: requiredPositiveInt('AGENT_TIMEOUT_MS', 5_000, 300_000),
    /** Minutes of silence after which a WhatsApp chat is forgotten. */
    SESSION_IDLE_MINUTES: requiredPositiveInt('SESSION_IDLE_MINUTES', 5, 1440),
    WORKER_CONCURRENCY: requiredPositiveInt('AI_WORKER_CONCURRENCY', 1, 50),
  };
}

type Config = ReturnType<typeof build>;
let cached: Config | undefined;

export function aiEnv(): Config {
  cached ??= build();

  return cached;
}

/** The WhatsApp credentials, or null when WhatsApp isn't usable (see lib/config/env.ts for why). */
export function whatsappConfig() {
  const ai = server.AI_INTEGRATIONS;

  return ai.enabled && ai.whatsapp.enabled ? ai.whatsapp : null;
}

/** Every Redis key the assistant uses sits under this prefix. */
export const aiKey = (...parts: string[]) => `ai:${parts.join(':')}`;
