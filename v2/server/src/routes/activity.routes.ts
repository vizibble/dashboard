import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createStopController,
  createStopReasonController,
  deleteStopController,
  deleteStopReasonController,
  getActivityController,
  listStopReasonsController,
  updateStopController,
  updateStopReasonController,
} from '@/controllers/activity.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

/** Stop reasons, recorded stops, and the activity (running / stops / OEE) built from readings and context. */
export const activityRouter = Router();

const member = [requireUser, requireOrganisationMember] as const;

activityRouter
  .route(routes.activity.device)
  .all(...member)
  .get(requirePermission({ device: ['read'], telemetry: ['read'] }), getActivityController);

// The reason list is part of production setup.
activityRouter
  .route(routes.stopReasons.collection)
  .all(...member)
  .get(requirePermission({ context: ['read'] }), listStopReasonsController)
  .post(requirePermission({ production: ['update'] }), createStopReasonController);

activityRouter
  .route(routes.stopReasons.item)
  .all(...member)
  .patch(requirePermission({ production: ['update'] }), updateStopReasonController)
  .delete(requirePermission({ production: ['update'] }), deleteStopReasonController);

activityRouter
  .route(routes.stops.device)
  .all(...member)
  .post(requirePermission({ context: ['update'] }), createStopController);

activityRouter
  .route(routes.stops.item)
  .all(...member)
  .patch(requirePermission({ context: ['update'] }), updateStopController)
  .delete(requirePermission({ context: ['delete'] }), deleteStopController);
