import { fromNodeHeaders } from 'better-auth/node';
import type { NextFunction, Request, Response } from 'express';

import { auth } from '@/lib/auth/auth';
import { ApiError } from '@/lib/core/http';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export async function requireUser(req: Request, _res: Response, next: NextFunction) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session) {
    throw new ApiError(401, 'Authentication required.');
  }
  if (!session.user.emailVerified) {
    throw new ApiError(403, 'Email verification required.');
  }
  req.userId = session.user.id;
  next();
}

export function currentUserId(req: Request): string {
  if (!req.userId) {
    throw new ApiError(401, 'Authentication required.');
  }

  return req.userId;
}
