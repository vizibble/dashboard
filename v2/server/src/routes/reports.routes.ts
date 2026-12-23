import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createReportController,
  deleteReportController,
  duplicateReportController,
  getReportController,
  listReportsController,
  listRunsController,
  previewReportController,
  sendReportController,
  setReportEnabledController,
  testReportController,
  updateReportController,
} from '@/controllers/reports.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { emailSendLimit } from '@/middleware/rate-limit';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const reportsRouter = Router();

const member = [requireUser, requireOrganisationMember];

reportsRouter
  .route(routes.reports.collection)
  .all(...member)
  .get(requirePermission({ report: ['read'] }), listReportsController)
  .post(requirePermission({ report: ['create'], telemetry: ['read'] }), createReportController);

// Previews read live telemetry, like a dashboard does.
reportsRouter
  .route(routes.reports.preview)
  .all(...member)
  .post(requirePermission({ report: ['read'], telemetry: ['read'] }), previewReportController);

reportsRouter
  .route(routes.reports.item)
  .all(...member)
  .get(requirePermission({ report: ['read'] }), getReportController)
  .put(requirePermission({ report: ['update'], telemetry: ['read'] }), updateReportController)
  .delete(requirePermission({ report: ['delete'] }), deleteReportController);

reportsRouter
  .route(routes.reports.enabled)
  .all(...member)
  .put(requirePermission({ report: ['update'] }), setReportEnabledController);

reportsRouter
  .route(routes.reports.duplicate)
  .all(...member)
  .post(requirePermission({ report: ['create'] }), duplicateReportController);

reportsRouter
  .route(routes.reports.send)
  .all(...member)
  .post(requirePermission({ report: ['update'] }), emailSendLimit, sendReportController);

reportsRouter
  .route(routes.reports.test)
  .all(...member)
  .post(requirePermission({ report: ['update'] }), emailSendLimit, testReportController);

reportsRouter
  .route(routes.reports.runs)
  .all(...member)
  .get(requirePermission({ report: ['read'] }), listRunsController);
