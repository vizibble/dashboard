import { createHmac } from 'node:crypto';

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

function getBoolean(key: string, defaultValue: boolean): boolean {
  const value = process.env[key];

  if (value === undefined || value === '') {
    return defaultValue;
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

/**
 * AI integrations (Vera). Vera is a separate MCP server; this server provides the integration
 * API it calls and runs the WhatsApp assistant. Off unless AI_INTEGRATIONS_ENABLED=true.
 *
 * Nothing here can stop the server from starting or deploying. If AI is switched on but
 * VERA_SERVICE_TOKEN is missing, it stays off and logs why. WhatsApp has its own gate and
 * stays off, with a logged reason, until all its keys are present.
 */
function derive(label: string): string {
  return createHmac('sha256', getEnv('BETTER_AUTH_SECRET')).update(label).digest('base64');
}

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
  if (!getBoolean('AI_INTEGRATIONS_ENABLED', false)) {
    return aiDisabled('AI integrations are disabled');
  }

  const serviceToken = getOptional('VERA_SERVICE_TOKEN');

  if (!serviceToken || serviceToken.length < 32) {
    console.warn(
      '[ai] AI_INTEGRATIONS_ENABLED is true but VERA_SERVICE_TOKEN is missing or shorter than 32 characters; AI integrations are off',
    );

    return aiDisabled('VERA_SERVICE_TOKEN is missing or too short');
  }

  // Encrypts WhatsApp grant tokens, phone numbers and chat memory. Derived unless set.
  const explicitKey = getOptional('AI_ENCRYPTION_KEY');

  const keyIsValid = explicitKey !== undefined && Buffer.from(explicitKey, 'base64').length === 32;

  if (explicitKey !== undefined && !keyIsValid) {
    console.warn('[ai] AI_ENCRYPTION_KEY is not 32 base64 bytes; using the derived key instead');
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

  const whatsappRequested = getBoolean('WHATSAPP_ENABLED', false);

  const whatsapp =
    whatsappRequested && missing.length === 0
      ? { enabled: true as const, ...(whatsappKeys as Record<keyof typeof whatsappKeys, string>) }
      : {
          enabled: false as const,
          reason: whatsappRequested ? `missing ${missing.join(', ')}` : 'WHATSAPP_ENABLED is not true',
        };

  if (whatsappRequested && !whatsapp.enabled) {
    console.warn(`[ai] WhatsApp is off: ${whatsapp.reason}`);
  }

  return {
    enabled: true as const,
    // The public MCP address AI clients use (audience of the access tokens we issue).
    mcpUrl: getOptional('VERA_MCP_URL') ?? `${getEnv('BETTER_AUTH_URL').replace(/\/+$/, '')}/mcp`,
    // Where the WhatsApp worker reaches Vera over the internal network.
    // Defaults to internal path on the same server instance.
    veraUrl: (getOptional('VERA_INTERNAL_URL') ?? `http://127.0.0.1:${getEnv('PORT')}/internal`).replace(
      /\/+$/,
      '',
    ),
    serviceToken,
    encryptionKey: keyIsValid ? explicitKey : derive('ai:encryption-key:v1'),
    // Shown to users while linking WhatsApp; only when WhatsApp is actually usable.
    whatsappNumber: whatsapp.enabled ? (getOptional('VERA_WHATSAPP_NUMBER') ?? null) : null,
    whatsapp,
  };
}

// Application configuration
export const env = {
  NODE_ENV: (process.env.NODE_ENV || 'development') as 'development' | 'production' | 'test',
  isProduction: process.env.NODE_ENV === 'production',
  isDevelopment: process.env.NODE_ENV !== 'production',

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
  SMTP_SECURE: getBoolean('SMTP_SECURE', process.env.SMTP_PORT === '465'),
  SMTP_USER: getEnv('SMTP_USER'),
  SMTP_PASSWORD: getEnv('SMTP_PASSWORD'),
  SMTP_FROM: getEnv('SMTP_FROM'),

  // AI integrations (Vera)
  AI_INTEGRATIONS: getAiIntegrations(),
} as const;
