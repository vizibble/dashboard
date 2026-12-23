import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createAlertController,
  deleteAlertController,
  getAlertController,
  listAlertEventsController,
  listAlertsController,
  previewAlertController,
  setAlertEnabledController,
  testAlertController,
  updateAlertController,
} from '@/controllers/alerts.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { emailSendLimit } from '@/middleware/rate-limit';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const alertsRouter = Router();

const member = [requireUser, requireOrganisationMember];

alertsRouter
  .route(routes.alerts.collection)
  .all(...member)
  .get(requirePermission({ alert: ['read'] }), listAlertsController)
  .post(requirePermission({ alert: ['create'], telemetry: ['read'] }), createAlertController);

// Previews read live telemetry, like a dashboard does.
alertsRouter
  .route(routes.alerts.preview)
  .all(...member)
  .post(requirePermission({ alert: ['read'], telemetry: ['read'] }), previewAlertController);

alertsRouter
  .route(routes.alerts.item)
  .all(...member)
  .get(requirePermission({ alert: ['read'] }), getAlertController)
  .put(requirePermission({ alert: ['update'], telemetry: ['read'] }), updateAlertController)
  .delete(requirePermission({ alert: ['delete'] }), deleteAlertController);

alertsRouter
  .route(routes.alerts.enabled)
  .all(...member)
  .put(requirePermission({ alert: ['update'] }), setAlertEnabledController);

alertsRouter
  .route(routes.alerts.test)
  .all(...member)
  .post(requirePermission({ alert: ['update'], telemetry: ['read'] }), emailSendLimit, testAlertController);

alertsRouter
  .route(routes.alerts.events)
  .all(...member)
  .get(requirePermission({ alert: ['read'] }), listAlertEventsController);
