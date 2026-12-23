import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4100),
  INTERNAL_PORT: z.coerce.number().int().min(1).max(65535).default(4101),

  VERA_PUBLIC_URL: z.url().optional(),
  VIZIBBLE_API_URL: z.url().optional(),
  VIZIBBLE_SERVICE_TOKEN: z.string().min(32).optional(),
  VIZIBBLE_OAUTH_ISSUER: z.url().optional(),
  VIZIBBLE_JWKS_URL: z.url().optional(),

  MCP_ALLOWED_ORIGINS: z
    .string()
    .default('*')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  VERA_DOCS_URL: z.url().optional(),
  VERA_PRIVACY_URL: z.url().optional(),
  VERA_TERMS_URL: z.url().optional(),
  HEALTH_TOKEN: z.string().min(32).optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    const result = schema.safeParse(process.env);

    if (!result.success) {
      const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');

      throw new Error(`Invalid Vera configuration:\n${problems}`);
    }
    cached = result.data;
  }

  return cached;
}

/** Web addresses worked out only from explicitly configured settings. */
export function urls() {
  const config = env();

  const betterAuthUrl = process.env.BETTER_AUTH_URL?.replace(/\/+$/, '');

  if (!betterAuthUrl) {
    throw new Error('Missing required environment variable: BETTER_AUTH_URL');
  }

  const configuredPublicUrl = config.VERA_PUBLIC_URL ?? process.env.VERA_MCP_URL?.replace(/\/mcp\/?$/, '');

  if (!configuredPublicUrl) {
    throw new Error('Missing required environment variable: VERA_PUBLIC_URL or VERA_MCP_URL');
  }

  const publicUrl = configuredPublicUrl.replace(/\/+$/, '');

  const issuer = (config.VIZIBBLE_OAUTH_ISSUER ?? `${betterAuthUrl}/api/v2/auth`).replace(/\/+$/, '');

  const apiBase = (config.VIZIBBLE_API_URL ?? betterAuthUrl).replace(/\/+$/, '') + '/api/v2';

  return {
    mcpUrl: `${publicUrl}/mcp`,
    resourceMetadataUrl: `${publicUrl}/.well-known/oauth-protected-resource/mcp`,
    issuer,
    jwksUrl: config.VIZIBBLE_JWKS_URL ?? `${issuer}/jwks`,
    apiBase,
  };
}
