import { afterAll, expect, spyOn, test } from 'bun:test';
import express from 'express';

import { errorHandler } from '@/middleware/error-handler';
import { requestContext } from '@/middleware/request-context';

process.env.LOG_LEVEL = 'error';

const logged = spyOn(console, 'error').mockImplementation(() => {});

afterAll(() => {
  delete process.env.LOG_LEVEL;
  logged.mockRestore();
});

test('an unexpected error is logged with its request, and share tokens stay out', async () => {
  const app = express();

  app.use(requestContext);
  app.use(express.json());
  app.post('/share/:token', () => {
    throw new Error('boom');
  });
  app.use(errorHandler);

  const server = app.listen(0);

  const { port } = server.address() as { port: number };

  const response = await fetch(`http://127.0.0.1:${port}/share/secret-value`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-request-id': 'req-1' },
    body: '{}',
  });

  server.close();

  const line = String(logged.mock.calls[0]?.[0]);

  expect(response.headers.get('x-request-id')).toBe('req-1');
  expect(JSON.parse(line)).toMatchObject({ requestId: 'req-1', method: 'POST', path: '/share/:token' });
  expect(line).not.toContain('secret-value');
});
