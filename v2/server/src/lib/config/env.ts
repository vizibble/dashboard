import { logger } from '@/lib/core/logger';

function getEnv(key: string): string {
  const value = process.env[key];

  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

function getPort(key: string): number {
  const port = Number(getEnv(key));

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${key} must be a valid port number`);
  }

  return port;
}

function getBoolean(key: string): boolean {
  const value = process.env[key];

  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  if (value !== 'true' && value !== 'false') {
    throw new Error(`${key} must be "true" or "false"`);
  }

  return value === 'true';
}

function getOptional(key: string): string | undefined {
  const value = process.env[key];

  return value ? value : undefined;
}

function getNodeEnvironment(): 'development' | 'production' | 'test' {
  const value = getEnv('NODE_ENV');

  if (value !== 'development' && value !== 'production' && value !== 'test') {
    throw new Error('NODE_ENV must be "development", "production", or "test"');
  }

  return value;
}

function getImageStorageDriver(): 'local' | 'r2' {
  const isProduction = process.env.NODE_ENV === 'production';

  const value = getOptional('IMAGE_STORAGE_DRIVER');

  if (!value) {
    throw new Error('Missing required environment variable: IMAGE_STORAGE_DRIVER');
  }

  if (value !== 'local' && value !== 'r2') {
    throw new Error('IMAGE_STORAGE_DRIVER must be "local" or "r2"');
  }
  if (isProduction && value !== 'r2') {
    throw new Error('IMAGE_STORAGE_DRIVER must be "r2" in production');
  }

  return value;
}

/**
 * AI integrations (Vera): the MCP server mounted in this app, the integration API it calls and
 * the WhatsApp assistant. Off unless AI_INTEGRATIONS_ENABLED=true.
 *
 * Nothing here can stop the server from starting or deploying. If AI is switched on but
 * VERA_SERVICE_TOKEN is missing, it stays off and logs why. WhatsApp has its own gate and
 * stays off, with a logged reason, until all its keys are present.
 */
const aiDisabled = (reason: string) => ({
  enabled: false as const,
  mcpUrl: null,
  veraUrl: null,
  serviceToken: null,
  encryptionKey: null,
  whatsappNumber: null,
  whatsapp: { enabled: false as const, reason },
});

function getAiIntegrations() {
  if (!getBoolean('AI_INTEGRATIONS_ENABLED')) {
    return aiDisabled('AI integrations are disabled');
  }

  const serviceToken = getOptional('VERA_SERVICE_TOKEN');

  if (!serviceToken || serviceToken.length < 32) {
    logger.warn(
      'AI_INTEGRATIONS_ENABLED is true but VERA_SERVICE_TOKEN is missing or shorter than 32 characters; AI integrations are off',
    );

    return aiDisabled('VERA_SERVICE_TOKEN is missing or too short');
  }

  const encryptionKey = getOptional('AI_ENCRYPTION_KEY');

  if (!encryptionKey || Buffer.from(encryptionKey, 'base64').length !== 32) {
    logger.warn(
      'AI_INTEGRATIONS_ENABLED is true but AI_ENCRYPTION_KEY is missing or invalid; AI integrations are off',
    );

    return aiDisabled('AI_ENCRYPTION_KEY is missing or invalid');
  }

  const mcpUrl = getOptional('VERA_MCP_URL');

  if (!mcpUrl) {
    logger.warn('AI_INTEGRATIONS_ENABLED is true but VERA_MCP_URL is missing; AI integrations are off');

    return aiDisabled('VERA_MCP_URL is missing');
  }

  // WhatsApp needs the assistant's model key and all four Meta values. Missing ones disable it.
  const whatsappKeys = {
    openaiApiKey: getOptional('OPENAI_API_KEY'),
    verifyToken: getOptional('WHATSAPP_VERIFY_TOKEN'),
    appSecret: getOptional('WHATSAPP_APP_SECRET'),
    accessToken: getOptional('WHATSAPP_ACCESS_TOKEN'),
    phoneNumberId: getOptional('WHATSAPP_PHONE_NUMBER_ID'),
  };

  const missing = Object.entries(whatsappKeys)
    .filter(([, value]) => !value)
    .map(([key]) => key);

  const whatsappRequested = getBoolean('WHATSAPP_ENABLED');

  const whatsapp =
    whatsappRequested && missing.length === 0
      ? { enabled: true as const, ...(whatsappKeys as Record<keyof typeof whatsappKeys, string>) }
      : {
          enabled: false as const,
          reason: whatsappRequested ? `missing ${missing.join(', ')}` : 'WHATSAPP_ENABLED is not true',
        };

  if (whatsappRequested && !whatsapp.enabled) {
    logger.warn(`WhatsApp is off: ${whatsapp.reason}`);
  }

  return {
    enabled: true as const,
    // The public MCP address AI clients use (audience of the access tokens we issue).
    mcpUrl: mcpUrl.replace(/\/+$/, ''),
    // Where the WhatsApp worker reaches Vera: the API's /internal path, never proxied to the internet.
    veraUrl: (getOptional('VERA_INTERNAL_URL') ?? `http://127.0.0.1:${getPort('PORT')}/internal`).replace(
      /\/+$/,
      '',
    ),
    serviceToken,
    encryptionKey,
    // Shown to users while linking WhatsApp; only when WhatsApp is actually usable.
    whatsappNumber: whatsapp.enabled ? (getOptional('VERA_WHATSAPP_NUMBER') ?? null) : null,
    whatsapp,
  };
}

// Application configuration
export const env = {
  NODE_ENV: getNodeEnvironment(),
  isProduction: getEnv('NODE_ENV') === 'production',
  isDevelopment: getEnv('NODE_ENV') !== 'production',
  IMAGE_STORAGE_DRIVER: getImageStorageDriver(),

  PORT: getPort('PORT'),

  // Client
  FRONTEND_URL: getEnv('FRONTEND_URL'),

  // Database
  DATABASE_URL: getEnv('DATABASE_URL'),

  // Authentication
  BETTER_AUTH_URL: getEnv('BETTER_AUTH_URL'),
  BETTER_AUTH_SECRET: getEnv('BETTER_AUTH_SECRET'),
  GOOGLE_CLIENT_ID: getOptional('GOOGLE_CLIENT_ID'),
  GOOGLE_CLIENT_SECRET: getOptional('GOOGLE_CLIENT_SECRET'),

  // Redis
  REDIS_URL: getEnv('REDIS_URL'),

  // Email
  SMTP_HOST: getEnv('SMTP_HOST'),
  SMTP_PORT: getPort('SMTP_PORT'),
  SMTP_SECURE: getBoolean('SMTP_SECURE'),
  SMTP_USER: getEnv('SMTP_USER'),
  SMTP_PASSWORD: getEnv('SMTP_PASSWORD'),
  SMTP_FROM: getEnv('SMTP_FROM'),

  // Cloudflare R2 (S3-compatible). Uploads return an app URL and an email-safe JPEG URL.
  R2_ACCOUNT_ID: getOptional('R2_ACCOUNT_ID'),
  R2_ACCESS_KEY_ID: getOptional('R2_ACCESS_KEY_ID'),
  R2_SECRET_ACCESS_KEY: getOptional('R2_SECRET_ACCESS_KEY'),
  R2_BUCKET_NAME: getOptional('R2_BUCKET_NAME'),
  R2_PUBLIC_URL: getOptional('R2_PUBLIC_URL'),

  // AI integrations (Vera)
  AI_INTEGRATIONS: getAiIntegrations(),
} as const;
