import type { ComponentType } from 'react';

import type { WidgetType } from '@/app/pages/dashboards/shared/types';
import { ActivityWidget } from '@/app/pages/dashboards/shared/widgets/activity-widget';
import { BreakdownWidget } from '@/app/pages/dashboards/shared/widgets/breakdown-widget';
import { DonutWidget } from '@/app/pages/dashboards/shared/widgets/donut-widget';
import { GaugeWidget } from '@/app/pages/dashboards/shared/widgets/gauge-widget';
import { KpiWidget } from '@/app/pages/dashboards/shared/widgets/kpi-widget';
import { LossesWidget } from '@/app/pages/dashboards/shared/widgets/losses-widget';
import { OeeWidget } from '@/app/pages/dashboards/shared/widgets/oee-widget';
import { StateWidget } from '@/app/pages/dashboards/shared/widgets/state-widget';
import { StatusWidget } from '@/app/pages/dashboards/shared/widgets/status-widget';
import { TableWidget } from '@/app/pages/dashboards/shared/widgets/table-widget';
import { TimeSeriesWidget } from '@/app/pages/dashboards/shared/widgets/time-series-widget';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';

/** Adding a visualisation = one component + one entry here (plus its type in the shared contract). */
export const WIDGET_COMPONENTS: Record<WidgetType, ComponentType<WidgetViewProps>> = {
  kpi: KpiWidget,
  line: TimeSeriesWidget,
  bar: TimeSeriesWidget,
  gauge: GaugeWidget,
  donut: DonutWidget,
  state: StateWidget,
  table: TableWidget,
  status: StatusWidget,
  oee: OeeWidget,
  losses: LossesWidget,
  activity: ActivityWidget,
  breakdown: BreakdownWidget,
};
