import { requireBearerAuth } from '@modelcontextprotocol/express';
import { afterAll, expect, test } from 'bun:test';
import express from 'express';
import type { AddressInfo } from 'node:net';

import { offerAllScopes } from '@/mcp/server/transport';

const app = express();

app.all(
  '/mcp',
  offerAllScopes,
  requireBearerAuth({
    verifier: {
      verifyAccessToken: (token) =>
        Promise.resolve({ token, clientId: 'c', scopes: [token], expiresAt: Date.now() / 1000 + 60 }),
    },
    requiredScopes: ['vizibble:read'],
  }),
  (_req, res) => void res.json({ ok: true }),
);

const server = app.listen(0);

const ask = (token?: string) =>
  fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

afterAll(() => void server.close());

test('sign-in offers making changes, but never requires it', async () => {
  const signedOut = await ask();
  expect(signedOut.status).toBe(401);
  expect(signedOut.headers.get('www-authenticate')).toContain(
    'scope="vizibble:read vizibble:write offline_access"',
  );
  expect((await ask('vizibble:read')).status).toBe(200);
  expect((await ask('openid')).status).toBe(403);
});
