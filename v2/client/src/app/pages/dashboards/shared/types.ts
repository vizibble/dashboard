export type {
  AnalyticsQuery,
  AnalyticsResult,
  DeviceStatus,
  DeviceStatusList,
  DiscoveredMetric,
  MetricInfo,
  MissingDevice,
  Series,
  SummaryValue,
} from '@vizibble/shared/analytics';

export type {
  Aggregation,
  BucketSize,
  CreateDashboardInput,
  CreateShareLinkInput,
  Dashboard,
  DashboardDetail,
  DashboardScope,
  MetricDataType,
  PublicDashboardQuery,
  ShareLink,
  TimeRange,
  UpdateDashboardInput,
  Widget,
  WidgetInput,
  WidgetLayoutInput,
  WidgetThreshold,
  WidgetType,
} from '@vizibble/shared/dashboards';

/**
 * Where a dashboard lives. Organisation dashboards have no target; template dashboards span the
 * template's devices.
 */
export type DashboardTarget =
  | { scope: 'organisation' }
  | { scope: 'location'; locationId: string }
  | { scope: 'device'; deviceId: string }
  | { scope: 'template'; templateId: string };

export type { DashboardFilters } from '@vizibble/shared/analytics';
