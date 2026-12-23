import type { NextFunction, Request, Response } from 'express';

import { ApiError } from '@/lib/core/http';
import { createLimiter } from '@/middleware/rate-limit';
import { sha256 } from '@/middleware/require-integration';
import { currentUserId } from '@/middleware/require-user';
import { findVerifiedUserQuery } from '@/models/integrations.models';

/**
 * Reports made through an AI channel may only email the person who asked for them, and only
 * use email-safe block types. A model can be steered by text in device names or messages, so
 * it must never be able to point a scheduled report at another inbox or add its own links.
 */
const REPORT_BLOCKS_FOR_AI = new Set([
  'heading',
  'kpi',
  'chart',
  'table',
  'device_status',
  'divider',
  'spacer',
]);

export async function restrictAiReport(req: Request, _res: Response, next: NextFunction) {
  const user = await findVerifiedUserQuery(currentUserId(req));

  const payload = (req.body ?? {}) as { recipients?: { email?: unknown }[]; blocks?: { type?: unknown }[] };

  const own = user?.email.toLowerCase();

  const recipients = Array.isArray(payload.recipients) ? payload.recipients : [];

  if (
    !own ||
    recipients.some(
      (recipient) => (typeof recipient?.email === 'string' ? recipient.email : '').toLowerCase() !== own,
    )
  ) {
    throw new ApiError(
      403,
      'Reports created here can only be emailed to you. Add other recipients in the dashboard.',
    );
  }
  const blocks = Array.isArray(payload.blocks) ? payload.blocks : [];

  if (blocks.some((block) => !REPORT_BLOCKS_FOR_AI.has(String(block?.type)))) {
    throw new ApiError(
      400,
      'Only heading, KPI, chart, table, machine status, divider and spacer blocks can be added here.',
    );
  }
  next();
}

/** Alerts made here notify only the person asking; recipients are never taken from a model. */
export async function restrictAiAlert(req: Request, _res: Response, next: NextFunction) {
  const user = await findVerifiedUserQuery(currentUserId(req));

  const payload = (req.body ?? {}) as { recipients?: unknown };

  const own = user?.email.toLowerCase();

  const recipients = Array.isArray(payload.recipients) ? payload.recipients : [];

  if (!own || recipients.some((email) => String(email ?? '').toLowerCase() !== own)) {
    throw new ApiError(
      403,
      'Alerts created here can only notify you. Add other recipients in the dashboard.',
    );
  }
  next();
}

// Costly or outward-facing actions are limited per person, per hour.
export const hourlyLimit = (name: string, limit: number) =>
  createLimiter(`ai-${name}`, {
    windowMs: 60 * 60_000,
    limit,
    keyGenerator: (req) => {
      const user = req.get('x-vizibble-user');

      const grant = req.get('x-vizibble-grant');

      if (user) {
        return `${name}:user:${user}`;
      }
      if (grant) {
        return `${name}:grant:${sha256(grant)}`;
      }

      return `${name}:service`;
    },
  });
