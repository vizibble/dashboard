import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createStopController,
  deleteStopController,
  getActivityController,
  updateStopController,
} from '@/controllers/activity.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

/** Recorded stops, and the activity (running / stops / OEE) built from readings and context. */
export const activityRouter = Router();

const member = [requireUser, requireOrganisationMember] as const;

activityRouter
  .route(routes.activity.device)
  .all(...member)
  .get(requirePermission({ device: ['read'], telemetry: ['read'] }), getActivityController);

activityRouter
  .route(routes.stops.device)
  .all(...member)
  .post(requirePermission({ context: ['update'] }), createStopController);

activityRouter
  .route(routes.stops.item)
  .all(...member)
  .patch(requirePermission({ context: ['update'] }), updateStopController)
  .delete(requirePermission({ context: ['delete'] }), deleteStopController);
