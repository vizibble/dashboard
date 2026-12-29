import { hostHeaderValidation, originValidation, requireBearerAuth } from '@modelcontextprotocol/express';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { Router, type RequestHandler } from 'express';
import { timingSafeEqual } from 'node:crypto';

import { logger } from '@/lib/core/logger';
import { env, urls } from '@/mcp/core/config';
import { REQUIRED_SCOPE, tokenVerifier, WRITE_SCOPE } from '@/mcp/server/auth';
import { createServerFactory, type McpDeps } from '@/mcp/server/server';

/**
 * CORS for browser-based MCP clients. Credentials are never allowed: the endpoint only
 * accepts a bearer token in the Authorization header.
 */
const cors: RequestHandler = (req, res, next) => {
  const origin = req.get('origin');

  if (origin) {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('vary', 'Origin');
    res.setHeader(
      'access-control-allow-headers',
      'authorization, content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id',
    );
    res.setHeader('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('access-control-expose-headers', 'www-authenticate, mcp-session-id, mcp-protocol-version');
    res.setHeader('access-control-max-age', '600');
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);

    return;
  }
  next();
};

/** Everything a client may ask for. Changing data still needs the person's own choice when connecting. */
const OFFERED_SCOPES = [REQUIRED_SCOPE, WRITE_SCOPE, 'offline_access'];

/**
 * Clients ask for exactly the scopes named in the sign-in challenge. The library names only the
 * required one there, which would hide "View and make changes" from the permission screen.
 */
export const offerAllScopes: RequestHandler = (_req, res, next) => {
  const setHeader = res.setHeader.bind(res);

  res.setHeader = (name, value) =>
    setHeader(
      name,
      name.toLowerCase() === 'www-authenticate' && typeof value === 'string'
        ? value.replace(`scope="${REQUIRED_SCOPE}"`, `scope="${OFFERED_SCOPES.join(' ')}"`)
        : value,
    );
  next();
};

/** One stateless handler: a fresh MCP server per request, bound to the authenticated caller. */
function createHandler(deps: McpDeps) {
  return toNodeHandler(
    createMcpHandler(createServerFactory(deps), {
      onerror: (error) => logger.error('MCP handler error', { error }),
    }),
  );
}

/** The public endpoint for AI clients (OAuth bearer tokens), plus its discovery document. */
export function mcpRouter(deps: McpDeps) {
  const allowAnyOrigin = env().MCP_ALLOWED_ORIGINS.includes('*');

  const { mcpUrl, resourceMetadataUrl, issuer } = urls();

  const handler = createHandler(deps);

  const router = Router();

  // RFC 9728 protected resource metadata: tells any MCP client where to sign the user in.
  const metadata: Record<string, unknown> = {
    resource: mcpUrl,
    authorization_servers: [issuer],
    scopes_supported: OFFERED_SCOPES,
    bearer_methods_supported: ['header'],
    resource_name: 'Vizibble',
  };

  // RFC 9728 optional fields: where people and directory reviewers find docs and policies.
  if (env().VERA_DOCS_URL) {
    metadata.resource_documentation = env().VERA_DOCS_URL;
  }
  if (env().VERA_PRIVACY_URL) {
    metadata.resource_policy_uri = env().VERA_PRIVACY_URL;
  }
  if (env().VERA_TERMS_URL) {
    metadata.resource_tos_uri = env().VERA_TERMS_URL;
  }
  router.get(
    ['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'],
    cors,
    (_req, res) => {
      res.json(metadata);
    },
  );

  const publicHost = new URL(mcpUrl).hostname;

  const originGuards = allowAnyOrigin ? [] : [originValidation([publicHost, ...env().MCP_ALLOWED_ORIGINS])];

  router.all(
    '/mcp',
    // DNS-rebinding / cross-site protection required by the Streamable HTTP transport.
    hostHeaderValidation([publicHost, 'localhost', '127.0.0.1', '[::1]']),
    cors,
    ...originGuards,
    (_req, res, next) => {
      res.setHeader('cache-control', 'no-store');
      next();
    },
    offerAllScopes,
    requireBearerAuth({
      verifier: tokenVerifier,
      requiredScopes: [REQUIRED_SCOPE],
      resourceMetadataUrl,
      expectedResource: new URL(mcpUrl),
    }),
    (req, res) => void handler(req, res, req.body),
  );

  return router;
}

/**
 * The internal endpoint for the main server's WhatsApp worker, served on its own port that is
 * never published or proxied, so it is reachable only from inside the network. It also needs
 * the shared service token plus the user's WhatsApp grant, which the main API validates again
 * on every call.
 */
export function internalMcpRouter(deps: McpDeps) {
  const handler = createHandler(deps);

  const router = Router();

  router.all('/mcp', internalAuth, (req, res) => void handler(req, res, req.body));

  return router;
}

const internalAuth: RequestHandler = (req, res, next) => {
  const token = env().VIZIBBLE_SERVICE_TOKEN ?? process.env.VERA_SERVICE_TOKEN ?? '';

  const expected = Buffer.from(token);

  const given = Buffer.from(req.get('authorization')?.replace(/^Bearer /i, '') ?? '');

  const grantToken = req.get('x-vizibble-grant');

  const userId = req.get('x-vizibble-user');

  if (
    !token ||
    given.length !== expected.length ||
    !timingSafeEqual(given, expected) ||
    !grantToken ||
    !userId
  ) {
    res.status(401).json({ error: 'Unauthorised' });

    return;
  }
  res.setHeader('cache-control', 'no-store');
  (req as unknown as { auth: unknown }).auth = {
    token: 'internal',
    clientId: 'whatsapp-assistant',
    scopes: [REQUIRED_SCOPE, WRITE_SCOPE],
    extra: {
      userId,
      grantToken,
      activeOrganisationId: req.get('x-vizibble-active-org') ?? null,
      defaultOrganisationId: req.get('x-vizibble-default-org') ?? null,
    },
  };
  next();
};
