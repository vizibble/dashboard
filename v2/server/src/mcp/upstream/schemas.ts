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
  dashboardDetailSchema,
  dashboardSchema,
  dashboardScopes,
  metricDataTypes,
  timeRanges,
  widgetSchema,
  widgetTypes,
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
  stopReasonSchema,
  stopSchema,
  type Activity,
  type CreateStopInput,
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

export { pickListSchema } from '@vizibble/shared/lists';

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

export { organisationSettingsSchema as settingsSchema } from '@vizibble/shared/organisation';

export {
  parameterSchema,
  templateSchema,
  templateSummarySchema,
  updateTemplateSchema,
  type TemplateParameterRequestInput as TemplateParameterInput,
} from '@vizibble/shared/templates';

import type { analyticsResultSchema } from '@vizibble/shared/analytics';
import type { WidgetType } from '@vizibble/shared/dashboards';

/** One analytics query as sent (defaults the server fills in may be left out). */
export type AnalyticsQuery = z.input<typeof analyticsQuerySchema>;
export type AnalyticsResult = z.infer<typeof analyticsResultSchema>;

export type WidgetInput = {
  title: string;
  type: WidgetType;
  metric_key: string;
  aggregation: 'latest' | 'raw' | 'avg' | 'min' | 'max' | 'sum' | 'count' | 'increase';
  time_range?: string | null;
  sources?: {
    device_id?: string;
    location_id?: string;
    template_id?: string;
  }[];
};
