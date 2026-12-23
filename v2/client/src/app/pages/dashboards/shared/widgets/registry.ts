import { lazy, type ComponentType } from 'react';

import type { WidgetType } from '@/app/pages/dashboards/shared/types';
import { ActivityWidget } from '@/app/pages/dashboards/shared/widgets/activity-widget';
import { BatteryWidget } from '@/app/pages/dashboards/shared/widgets/battery-widget';
import { BreakdownWidget } from '@/app/pages/dashboards/shared/widgets/breakdown-widget';
import { CompassWidget } from '@/app/pages/dashboards/shared/widgets/compass-widget';
import { DonutWidget } from '@/app/pages/dashboards/shared/widgets/donut-widget';
import { GaugeWidget } from '@/app/pages/dashboards/shared/widgets/gauge-widget';
import { IndicatorWidget } from '@/app/pages/dashboards/shared/widgets/indicator-widget';
import { KpiWidget } from '@/app/pages/dashboards/shared/widgets/kpi-widget';
import { LevelWidget } from '@/app/pages/dashboards/shared/widgets/level-widget';
import { LinearWidget } from '@/app/pages/dashboards/shared/widgets/linear-widget';
import { OeeWidget } from '@/app/pages/dashboards/shared/widgets/oee-widget';
import { RadialWidget } from '@/app/pages/dashboards/shared/widgets/radial-widget';
import { StatWidget } from '@/app/pages/dashboards/shared/widgets/stat-widget';
import { StateWidget } from '@/app/pages/dashboards/shared/widgets/state-widget';
import { TableWidget } from '@/app/pages/dashboards/shared/widgets/table-widget';
import { ThermometerWidget } from '@/app/pages/dashboards/shared/widgets/thermometer-widget';
import { TimeSeriesWidget } from '@/app/pages/dashboards/shared/widgets/time-series-widget';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';

/** Leaflet is large and only maps need it, so it loads when the first map widget appears. */
const MapWidget = lazy(() =>
  import('@/app/pages/dashboards/shared/widgets/map-widget').then((m) => ({ default: m.MapWidget })),
);

/** Adding a visualisation = one component + one entry here (plus its type in the shared contract). */
export const WIDGET_COMPONENTS: Record<WidgetType, ComponentType<WidgetViewProps>> = {
  kpi: KpiWidget,
  stat: StatWidget,
  line: TimeSeriesWidget,
  area: TimeSeriesWidget,
  bar: TimeSeriesWidget,
  gauge: GaugeWidget,
  radial: RadialWidget,
  thermometer: ThermometerWidget,
  level: LevelWidget,
  battery: BatteryWidget,
  linear: LinearWidget,
  compass: CompassWidget,
  donut: DonutWidget,
  indicator: IndicatorWidget,
  state: StateWidget,
  table: TableWidget,
  map: MapWidget,
  oee: OeeWidget,
  activity: ActivityWidget,
  breakdown: BreakdownWidget,
};
