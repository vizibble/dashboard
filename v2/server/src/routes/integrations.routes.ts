import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

import {
  createStopController,
  getActivityController,
  listStopReasonsController,
} from '@/controllers/activity.controllers';
import {
  createAlertController,
  deleteAlertController,
  getAlertController,
  listAlertEventsController,
  listAlertsController,
  patchAlertController,
  setAlertEnabledController,
} from '@/controllers/alerts.controllers';
import { discoverMetricsController, runAnalyticsController } from '@/controllers/analytics.controllers';
import { getDeviceContextController, setDeviceContextController } from '@/controllers/context.controllers';
import {
  createDashboardController,
  createWidgetController,
  deleteDashboardController,
  deleteWidgetController,
  getDashboardController,
  listDashboardsController,
  updateDashboardController,
  updateWidgetController,
} from '@/controllers/dashboards.controllers';
import {
  createDeviceController,
  deleteDeviceController,
  getDeviceController,
  updateDeviceController,
} from '@/controllers/devices.controllers';
import {
  completeWhatsappLinkController,
  createWhatsappLinkCodeController,
  disconnectAiClientController,
  getIntegrationMeController,
  getIntegrationOrganisationController,
  getIntegrationsController,
  listReadingsController,
  listScopedDevicesController,
  renderChartController,
  revokeCurrentGrantController,
  revokeWhatsappGrantController,
} from '@/controllers/integrations.controllers';
import {
  createJobCardController,
  createRejectController,
  deleteJobCardController,
  listJobCardsController,
  updateJobCardController,
} from '@/controllers/job-cards.controllers';
import { getListsController } from '@/controllers/lists.controllers';
import {
  createLocationController,
  deleteLocationController,
  getLocationController,
  listLocationsController,
  updateLocationController,
} from '@/controllers/locations.controllers';
import { getSettingsController, updateSettingsController } from '@/controllers/organisation.controllers';
import {
  createReportController,
  deleteReportController,
  getReportController,
  listReportsController,
  listRunsController,
  patchReportController,
  sendReportController,
  setReportEnabledController,
} from '@/controllers/reports.controllers';
import {
  createParameterController,
  createTemplateController,
  deleteTemplateController,
  getTemplateController,
  listParametersController,
  listTemplatesController,
  replaceTemplateParametersController,
  updateTemplateController,
} from '@/controllers/templates.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { ApiError } from '@/lib/core/http';
import {
  auditIntegrationCall,
  requireIntegrationService,
  requireIntegrationUser,
  requireIntegrationWrite,
  sha256,
} from '@/middleware/require-integration';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { currentUserId, requireUser } from '@/middleware/require-user';
import { findVerifiedUserQuery } from '@/models/integrations.models';
import type { NextFunction, Request, Response } from 'express';

export const integrationsRouter = Router();

integrationsRouter.route(routes.integrations.overview).get(requireUser, getIntegrationsController);

integrationsRouter.post(
  routes.integrations.whatsappLinkCodes,
  rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  }),
  requireUser,
  createWhatsappLinkCodeController,
);

integrationsRouter
  .route(routes.integrations.whatsappGrant)
  .delete(requireUser, revokeWhatsappGrantController);

integrationsRouter.route(routes.integrations.aiClient).delete(requireUser, disconnectAiClientController);

const integrationApi = Router();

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

async function restrictAiReport(req: Request, _res: Response, next: NextFunction) {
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
async function restrictAiAlert(req: Request, _res: Response, next: NextFunction) {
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
const hourlyLimit = (name: string, limit: number) =>
  rateLimit({
    windowMs: 60 * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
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

const reportSendLimit = hourlyLimit('report', 10);

const chartLimit = hourlyLimit('chart', 60);

integrationApi.use(
  '/integrations/v1',
  requireIntegrationService,
  rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => {
      const user = req.get('x-vizibble-user');

      const grant = req.get('x-vizibble-grant');

      if (user) {
        return `user:${user}`;
      }
      if (grant) {
        return `grant:${sha256(grant)}`;
      }

      return 'service';
    },
  }),
);

integrationApi.post(routes.integrationApi.whatsappLink, completeWhatsappLinkController);

integrationApi.use('/integrations/v1', requireIntegrationUser, auditIntegrationCall);

integrationApi.get(routes.integrationApi.me, getIntegrationMeController);
integrationApi.delete(routes.integrationApi.whatsappGrant, revokeCurrentGrantController);

const member = [requireOrganisationMember] as const;

const writer = [requireOrganisationMember, requireIntegrationWrite] as const;

integrationApi.get(routes.integrationApi.organisation, ...member, getIntegrationOrganisationController);

integrationApi.get(
  routes.integrationApi.locations,
  ...member,
  requirePermission({ location: ['read'] }),
  listLocationsController,
);

integrationApi.get(
  routes.integrationApi.location,
  ...member,
  requirePermission({ location: ['read'] }),
  getLocationController,
);

integrationApi.get(
  routes.integrationApi.devices,
  ...member,
  requirePermission({ device: ['read'] }),
  listScopedDevicesController,
);

integrationApi.get(
  routes.integrationApi.device,
  ...member,
  requirePermission({ device: ['read'] }),
  getDeviceController,
);

integrationApi.get(
  routes.integrationApi.activity,
  ...member,
  requirePermission({ device: ['read'], telemetry: ['read'] }),
  getActivityController,
);

integrationApi.get(
  routes.integrationApi.deviceContext,
  ...member,
  requirePermission({ context: ['read'] }),
  getDeviceContextController,
);

integrationApi.post(
  routes.integrationApi.deviceContext,
  ...writer,
  requirePermission({ context: ['update'] }),
  setDeviceContextController,
);

integrationApi.get(
  routes.integrationApi.jobCards,
  ...member,
  requirePermission({ context: ['read'] }),
  listJobCardsController,
);

integrationApi.post(
  routes.integrationApi.jobCards,
  ...writer,
  requirePermission({ context: ['update'] }),
  createJobCardController,
);

integrationApi.patch(
  routes.integrationApi.jobCard,
  ...writer,
  requirePermission({ context: ['update'] }),
  updateJobCardController,
);

integrationApi.post(
  routes.integrationApi.jobCardRejects,
  ...writer,
  requirePermission({ context: ['update'] }),
  createRejectController,
);

integrationApi.delete(
  routes.integrationApi.jobCard,
  ...writer,
  requirePermission({ context: ['delete'] }),
  deleteJobCardController,
);

integrationApi.get(
  routes.integrationApi.stopReasons,
  ...member,
  requirePermission({ context: ['read'] }),
  listStopReasonsController,
);

integrationApi.get(
  routes.integrationApi.lists,
  ...member,
  requirePermission({ context: ['read'] }),
  getListsController,
);

integrationApi.post(
  routes.integrationApi.deviceStops,
  ...writer,
  requirePermission({ context: ['update'] }),
  createStopController,
);

integrationApi.post(
  routes.integrationApi.metrics,
  ...member,
  requirePermission({ telemetry: ['read'] }),
  discoverMetricsController,
);

integrationApi.post(
  routes.integrationApi.analytics,
  ...member,
  requirePermission({ telemetry: ['read'] }),
  runAnalyticsController,
);

integrationApi.get(
  routes.integrationApi.readings,
  ...member,
  requirePermission({ telemetry: ['read'] }),
  listReadingsController,
);

integrationApi.get(
  routes.integrationApi.dashboards,
  ...member,
  requirePermission({ dashboard: ['read'] }),
  listDashboardsController,
);

integrationApi.get(
  routes.integrationApi.dashboard,
  ...member,
  requirePermission({ dashboard: ['read'] }),
  getDashboardController,
);

integrationApi.get(
  routes.integrationApi.templates,
  ...member,
  requirePermission({ template: ['read'] }),
  listTemplatesController,
);

integrationApi.get(
  routes.integrationApi.template,
  ...member,
  requirePermission({ template: ['read'] }),
  getTemplateController,
);

integrationApi.get(
  routes.integrationApi.parameters,
  ...member,
  requirePermission({ template: ['read'] }),
  listParametersController,
);

integrationApi.post(
  routes.integrationApi.parameters,
  ...writer,
  requirePermission({ template: ['create'] }),
  createParameterController,
);

integrationApi.get(
  routes.integrationApi.settings,
  ...member,
  requirePermission({ settings: ['read'] }),
  getSettingsController,
);

integrationApi.post(
  routes.integrationApi.locations,
  ...writer,
  requirePermission({ location: ['create'] }),
  createLocationController,
);

integrationApi.patch(
  routes.integrationApi.location,
  ...writer,
  requirePermission({ location: ['update'] }),
  updateLocationController,
);

integrationApi.delete(
  routes.integrationApi.location,
  ...writer,
  requirePermission({ location: ['delete'] }),
  deleteLocationController,
);

integrationApi.post(
  routes.integrationApi.devices,
  ...writer,
  requirePermission({ device: ['create'] }),
  createDeviceController,
);

integrationApi.patch(
  routes.integrationApi.device,
  ...writer,
  requirePermission({ device: ['update'] }),
  updateDeviceController,
);

integrationApi.delete(
  routes.integrationApi.device,
  ...writer,
  requirePermission({ device: ['delete'] }),
  deleteDeviceController,
);

integrationApi.post(
  routes.integrationApi.templates,
  ...writer,
  requirePermission({ template: ['create'] }),
  createTemplateController,
);

integrationApi.patch(
  routes.integrationApi.template,
  ...writer,
  requirePermission({ template: ['update'] }),
  updateTemplateController,
);

integrationApi.put(
  routes.integrationApi.templateParameters,
  ...writer,
  requirePermission({ template: ['update'] }),
  replaceTemplateParametersController,
);

integrationApi.delete(
  routes.integrationApi.template,
  ...writer,
  requirePermission({ template: ['delete'] }),
  deleteTemplateController,
);

integrationApi.post(
  routes.integrationApi.dashboards,
  ...writer,
  requirePermission({ dashboard: ['create'] }),
  createDashboardController,
);

integrationApi.patch(
  routes.integrationApi.dashboard,
  ...writer,
  requirePermission({ dashboard: ['update'] }),
  updateDashboardController,
);

integrationApi.delete(
  routes.integrationApi.dashboard,
  ...writer,
  requirePermission({ dashboard: ['delete'] }),
  deleteDashboardController,
);

integrationApi.post(
  routes.integrationApi.dashboardWidgets,
  ...writer,
  requirePermission({ dashboard: ['update'] }),
  createWidgetController,
);

integrationApi.put(
  routes.integrationApi.dashboardWidget,
  ...writer,
  requirePermission({ dashboard: ['update'] }),
  updateWidgetController,
);

integrationApi.delete(
  routes.integrationApi.dashboardWidget,
  ...writer,
  requirePermission({ dashboard: ['update'] }),
  deleteWidgetController,
);

integrationApi.patch(
  routes.integrationApi.settings,
  ...writer,
  requirePermission({ production: ['update'] }),
  updateSettingsController,
);

integrationApi.get(
  routes.integrationApi.alerts,
  ...member,
  requirePermission({ alert: ['read'] }),
  listAlertsController,
);

integrationApi.get(
  routes.integrationApi.alert,
  ...member,
  requirePermission({ alert: ['read'] }),
  getAlertController,
);

integrationApi.get(
  routes.integrationApi.alertEvents,
  ...member,
  requirePermission({ alert: ['read'] }),
  listAlertEventsController,
);

integrationApi.post(
  routes.integrationApi.alerts,
  ...writer,
  requirePermission({ alert: ['create'], telemetry: ['read'] }),
  restrictAiAlert,
  createAlertController,
);

integrationApi.patch(
  routes.integrationApi.alert,
  ...writer,
  requirePermission({ alert: ['update'], telemetry: ['read'] }),
  restrictAiAlert,
  patchAlertController,
);

integrationApi.put(
  routes.integrationApi.alertEnabled,
  ...writer,
  requirePermission({ alert: ['update'] }),
  setAlertEnabledController,
);

integrationApi.delete(
  routes.integrationApi.alert,
  ...writer,
  requirePermission({ alert: ['delete'] }),
  deleteAlertController,
);

integrationApi.post(
  routes.integrationApi.chart,
  ...member,
  requirePermission({ telemetry: ['read'] }),
  chartLimit,
  renderChartController,
);

integrationApi.get(
  routes.integrationApi.reports,
  ...member,
  requirePermission({ report: ['read'] }),
  listReportsController,
);

integrationApi.get(
  routes.integrationApi.report,
  ...member,
  requirePermission({ report: ['read'] }),
  getReportController,
);

integrationApi.get(
  routes.integrationApi.reportRuns,
  ...member,
  requirePermission({ report: ['read'] }),
  listRunsController,
);

integrationApi.post(
  routes.integrationApi.reports,
  ...writer,
  requirePermission({ report: ['create'], telemetry: ['read'] }),
  restrictAiReport,
  createReportController,
);

// Recipients and branding are never taken from the request: the patch keeps what is saved.
integrationApi.patch(
  routes.integrationApi.report,
  ...writer,
  requirePermission({ report: ['update'], telemetry: ['read'] }),
  restrictAiReport,
  patchReportController,
);

integrationApi.put(
  routes.integrationApi.reportEnabled,
  ...writer,
  requirePermission({ report: ['update'] }),
  setReportEnabledController,
);

integrationApi.post(
  routes.integrationApi.reportSend,
  ...writer,
  requirePermission({ report: ['update'] }),
  reportSendLimit,
  sendReportController,
);

integrationApi.delete(
  routes.integrationApi.report,
  ...writer,
  requirePermission({ report: ['delete'] }),
  deleteReportController,
);

integrationsRouter.use(integrationApi);
