import type { z } from 'zod';

import type { analyticsQuerySchema } from '@vizibble/shared/analytics';

/**
 * The integration API contract (v1), taken straight from the main server's `shared` package.
 * Vera validates every response against these same schemas the server answers with, so a
 * contract change is a type error here rather than a surprise at runtime. Nothing is copied.
 */

export {
  alertCalculations,
  alertDetailSchema,
  alertEventSchema,
  alertFrequencies,
  alertLimitOperators,
  alertOperators,
  alertSummarySchema,
  defaultCalculation,
  type AlertDetail,
} from '@vizibble/shared/alerts';

export {
  analyticsBatchResultSchema,
  discoveredMetricSchema,
  type MetricInfo,
} from '@vizibble/shared/analytics';

export {
  aggregations,
  bucketSizes,
  dashboardDetailSchema,
  dashboardSchema,
  dashboardScopes,
  metricDataTypes,
  timeRanges,
  widgetTypes,
  type DashboardDetail,
  type WidgetLayoutInput,
  type WidgetType,
} from '@vizibble/shared/dashboards';

export { deviceSchema } from '@vizibble/shared/devices';

export {
  integrationMeSchema as meSchema,
  organisationAccessSchema,
  readingsPageSchema,
  scopedDeviceListSchema,
} from '@vizibble/shared/integrations';

export {
  activitySchema,
  stopSchema,
  type Activity,
  type CreateStopInput,
  type UpdateStopInput,
} from '@vizibble/shared/activity';

export { deviceContextSchema, type SetContextInput } from '@vizibble/shared/context';

export {
  createJobCardSchema,
  jobCardSchema,
  updateJobCardSchema,
  type CreateJobCardInput,
  type CreateRejectInput,
  type JobCard,
  type UpdateJobCardInput,
} from '@vizibble/shared/job-cards';

export {
  listOptionSchema,
  pickListSchema,
  type CreateOptionInput,
  type SaveOptionInput,
} from '@vizibble/shared/lists';

export { locationSchema, type Location } from '@vizibble/shared/locations';

export {
  DEFAULT_PERIOD_BY_FREQUENCY as defaultReportPeriod,
  reportDetailSchema,
  reportFrequencies,
  reportPeriods,
  reportRunSchema,
  reportSummarySchema,
  type ReportSummary,
} from '@vizibble/shared/reports';

export {
  clockTimeSchema,
  organisationSettingsSchema as settingsSchema,
  shiftsSchema,
  timezoneSchema,
  type UpdateOrganisationSettingsInput,
} from '@vizibble/shared/organisation';

export {
  parameterSchema,
  templateSchema,
  templateSummarySchema,
  updateTemplateSchema,
  type CreateUnitInput,
  type TemplateParameterRequestInput as TemplateParameterInput,
} from '@vizibble/shared/templates';

import type { analyticsResultSchema } from '@vizibble/shared/analytics';
import type { widgetInputSchema } from '@vizibble/shared/dashboards';

/** One analytics query as sent (defaults the server fills in may be left out). */
export type AnalyticsQuery = z.input<typeof analyticsQuerySchema>;
export type AnalyticsResult = z.infer<typeof analyticsResultSchema>;

/** A whole widget as sent: an update replaces every setting. */
export type WidgetInput = z.input<typeof widgetInputSchema>;
