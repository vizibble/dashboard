import type { RequestHandler } from 'express';

import { withLogContext } from '@/lib/core/logger';

const SAFE_ID = /^[\w-]{1,100}$/;

/**
 * Gives each request an id that every log line written while handling it carries. It is also
 * returned as `x-request-id`, so a user's report can be matched to the logs.
 */
export const requestContext: RequestHandler = (req, res, next) => {
  const given = req.get('x-request-id');

  const requestId = given && SAFE_ID.test(given) ? given : crypto.randomUUID();

  res.setHeader('x-request-id', requestId);
  withLogContext({ requestId }, next);
};
