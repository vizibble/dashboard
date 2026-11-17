import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  discoverMetricsController,
  listDeviceStatusController,
  runAnalyticsController,
} from '@/controllers/analytics.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const analyticsRouter = Router();

analyticsRouter
  .route(routes.analytics.query)
  .all(requireUser, requireOrganisationMember)
  .post(requirePermission({ telemetry: ['read'] }), runAnalyticsController);

analyticsRouter
  .route(routes.analytics.metrics)
  .all(requireUser, requireOrganisationMember)
  .post(requirePermission({ telemetry: ['read'] }), discoverMetricsController);

analyticsRouter
  .route(routes.analytics.devices)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ device: ['read'] }), listDeviceStatusController);
