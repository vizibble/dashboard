import { pushTokenSchema } from '@vizibble/shared/push';
import type { Request, Response } from 'express';

import { body, parse } from '@/lib/core/http';
import { currentUserId } from '@/middleware/require-user';
import { removePushTokenQuery, savePushTokenQuery } from '@/models/push.models';

export async function savePushTokenController(req: Request, res: Response) {
  const { token } = parse(pushTokenSchema, body(req));

  await savePushTokenQuery(currentUserId(req), token);

  return res.status(204).end();
}

export async function removePushTokenController(req: Request, res: Response) {
  const { token } = parse(pushTokenSchema, body(req));

  await removePushTokenQuery(currentUserId(req), token);

  return res.status(204).end();
}
