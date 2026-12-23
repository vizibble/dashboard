import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import { getDeviceContextController } from '@/controllers/context.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

/** The context of each device. */
export const contextRouter = Router();

const member = [requireUser, requireOrganisationMember] as const;

contextRouter
  .route(routes.context.device)
  .all(...member)
  .get(requirePermission({ context: ['read'] }), getDeviceContextController);
