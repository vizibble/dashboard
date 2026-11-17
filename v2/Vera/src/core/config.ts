import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4100),
  /**
   * A second port for the main server's own WhatsApp assistant. It is never published or
   * proxied: only containers on the internal network can reach it.
   */
  INTERNAL_PORT: z.coerce.number().int().min(1).max(65535).default(4101),

  /** Public origin of Vera, e.g. https://app.vizibble.in. The MCP endpoint is ${VERA_PUBLIC_URL}/mcp. */
  VERA_PUBLIC_URL: z.url(),

  /** The main server. Vera keeps no data of its own: every read and write goes through it. */
  VIZIBBLE_API_URL: z.url(),
  /** Same value as VERA_SERVICE_TOKEN on the main server. */
  VIZIBBLE_SERVICE_TOKEN: z.string().min(32),
  /** Better Auth base URL + base path, e.g. https://app.vizibble.in/api/v2/auth */
  VIZIBBLE_OAUTH_ISSUER: z.url(),
  /** Where to fetch signing keys. Defaults to the issuer; inside a stack, point it at the API directly. */
  VIZIBBLE_JWKS_URL: z.url().optional(),

  /**
   * Browser origins (hostnames) allowed to call /mcp, or "*" for any MCP client (the default).
   * /mcp authenticates with bearer tokens, never cookies, so a foreign page cannot ride a
   * user's session; DNS rebinding is blocked by the Host check. List hostnames to lock it down.
   */
  MCP_ALLOWED_ORIGINS: z
    .string()
    .default('*')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  /** Public pages announced in OAuth resource metadata (directory listings need a privacy policy). */
  VERA_DOCS_URL: z.url().optional(),
  VERA_PRIVACY_URL: z.url().optional(),
  VERA_TERMS_URL: z.url().optional(),
  /** Bearer token for detailed /health output. Without it, /health only reports up/down. */
  HEALTH_TOKEN: z.string().min(32).optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Validated lazily, so the service refuses to start (loudly) on a bad configuration. */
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

/** URLs derived from the configuration. */
export function urls() {
  const config = env();
  const publicUrl = config.VERA_PUBLIC_URL.replace(/\/+$/, '');
  const issuer = config.VIZIBBLE_OAUTH_ISSUER.replace(/\/+$/, '');
  return {
    mcpUrl: `${publicUrl}/mcp`,
    resourceMetadataUrl: `${publicUrl}/.well-known/oauth-protected-resource/mcp`,
    issuer,
    jwksUrl: config.VIZIBBLE_JWKS_URL ?? `${issuer}/jwks`,
    apiBase: `${config.VIZIBBLE_API_URL.replace(/\/+$/, '')}/api/v2`,
  };
}
