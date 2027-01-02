import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createStopController,
  deleteStopController,
  getActivityController,
  updateStopController,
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
  updateLayoutController,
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
  createJobsController,
  createRejectController,
  deleteJobController,
  deleteRejectController,
  getJobController,
  listJobsController,
  startJobController,
  updateJobController,
  updateJobRunController,
} from '@/controllers/jobs.controllers';
import {
  createOptionController,
  deleteOptionController,
  getListsController,
  updateOptionController,
} from '@/controllers/lists.controllers';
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
  duplicateReportController,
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
  createUnitController,
  deleteTemplateController,
  getTemplateController,
  listParametersController,
  listTemplatesController,
  replaceTemplateParametersController,
  updateTemplateController,
} from '@/controllers/templates.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { hourlyLimit, restrictAiAlert, restrictAiReport } from '@/middleware/ai-restrictions';
import { createLimiter } from '@/middleware/rate-limit';
import {
  auditIntegrationCall,
  requireIntegrationService,
  requireIntegrationUser,
  requireIntegrationWrite,
  sha256,
} from '@/middleware/require-integration';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const integrationsRouter = Router();

integrationsRouter.route(routes.integrations.overview).get(requireUser, getIntegrationsController);

integrationsRouter.post(
  routes.integrations.whatsappLinkCodes,
  createLimiter('whatsapp-link-code', { windowMs: 15 * 60_000, limit: 10 }),
  requireUser,
  createWhatsappLinkCodeController,
);

integrationsRouter
  .route(routes.integrations.whatsappGrant)
  .delete(requireUser, revokeWhatsappGrantController);

integrationsRouter.route(routes.integrations.aiClient).delete(requireUser, disconnectAiClientController);

const integrationApi = Router();

const reportSendLimit = hourlyLimit('report', 10);

const chartLimit = hourlyLimit('chart', 60);

integrationApi.use(
  '/integrations/v1',
  requireIntegrationService,
  createLimiter('integration-api', {
    windowMs: 60_000,
    limit: 300,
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
  routes.integrationApi.jobs,
  ...member,
  requirePermission({ context: ['read'] }),
  listJobsController,
);

integrationApi.post(
  routes.integrationApi.jobs,
  ...writer,
  requirePermission({ context: ['update'] }),
  createJobsController,
);

integrationApi.get(
  routes.integrationApi.job,
  ...member,
  requirePermission({ context: ['read'] }),
  getJobController,
);

integrationApi.post(
  routes.integrationApi.jobStart,
  ...writer,
  requirePermission({ context: ['update'] }),
  startJobController,
);

integrationApi.patch(
  routes.integrationApi.jobRun,
  ...writer,
  requirePermission({ context: ['update'] }),
  updateJobRunController,
);

integrationApi.patch(
  routes.integrationApi.job,
  ...writer,
  requirePermission({ context: ['update'] }),
  updateJobController,
);

integrationApi.post(
  routes.integrationApi.jobRunRejects,
  ...writer,
  requirePermission({ context: ['update'] }),
  createRejectController,
);

integrationApi.delete(
  routes.integrationApi.job,
  ...writer,
  requirePermission({ context: ['delete'] }),
  deleteJobController,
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

integrationApi.post(
  routes.integrationApi.units,
  ...writer,
  requirePermission({ template: ['create'] }),
  createUnitController,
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

integrationApi.put(
  routes.integrationApi.dashboardLayout,
  ...writer,
  requirePermission({ dashboard: ['update'] }),
  updateLayoutController,
);

integrationApi.patch(
  routes.integrationApi.settings,
  ...writer,
  requirePermission({ production: ['update'] }),
  updateSettingsController,
);

integrationApi.post(
  routes.integrationApi.lists,
  ...writer,
  requirePermission({ list: ['update'] }),
  createOptionController,
);

integrationApi.patch(
  routes.integrationApi.listEntry,
  ...writer,
  requirePermission({ list: ['update'] }),
  updateOptionController,
);

integrationApi.delete(
  routes.integrationApi.listEntry,
  ...writer,
  requirePermission({ list: ['update'] }),
  deleteOptionController,
);

integrationApi.patch(
  routes.integrationApi.stop,
  ...writer,
  requirePermission({ context: ['update'] }),
  updateStopController,
);

integrationApi.delete(
  routes.integrationApi.stop,
  ...writer,
  requirePermission({ context: ['delete'] }),
  deleteStopController,
);

integrationApi.delete(
  routes.integrationApi.jobRunReject,
  ...writer,
  requirePermission({ context: ['update'] }),
  deleteRejectController,
);

// Copies the saved recipients, but switched off, so nothing is emailed until someone turns it on.
integrationApi.post(
  routes.integrationApi.reportDuplicate,
  ...writer,
  requirePermission({ report: ['create'] }),
  duplicateReportController,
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
