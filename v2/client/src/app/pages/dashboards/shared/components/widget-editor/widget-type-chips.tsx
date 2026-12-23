import {
  BatteryHighIcon,
  ChartBarHorizontalIcon,
  ChartBarIcon,
  ChartDonutIcon,
  ChartLineIcon,
  ChartLineUpIcon,
  CircleNotchIcon,
  CompassIcon,
  DropHalfBottomIcon,
  GaugeIcon,
  HashIcon,
  LightbulbIcon,
  MapPinIcon,
  PulseIcon,
  SpeedometerIcon,
  TableIcon,
  ThermometerSimpleIcon,
  ToggleLeftIcon,
  TrendUpIcon,
  UsersIcon,
  type Icon,
} from '@phosphor-icons/react';

import type { WidgetEditor } from '@/app/pages/dashboards/shared/hooks/use-widget-editor';
import { WIDGET_TYPE_LABELS } from '@/app/pages/dashboards/shared/lib/labels';
import { unavailableReason } from '@/app/pages/dashboards/shared/lib/widget-capabilities';
import type { WidgetType } from '@/app/pages/dashboards/shared/types';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/shared/components/ui/tooltip';
import { cn } from '@/app/shared/utils/cn';

const TYPE_ICONS: Record<WidgetType, Icon> = {
  kpi: HashIcon,
  stat: TrendUpIcon,
  gauge: GaugeIcon,
  radial: CircleNotchIcon,
  thermometer: ThermometerSimpleIcon,
  level: DropHalfBottomIcon,
  battery: BatteryHighIcon,
  linear: ChartBarHorizontalIcon,
  compass: CompassIcon,
  donut: ChartDonutIcon,
  indicator: LightbulbIcon,
  line: ChartLineIcon,
  area: ChartLineUpIcon,
  bar: ChartBarIcon,
  state: ToggleLeftIcon,
  table: TableIcon,
  map: MapPinIcon,
  oee: SpeedometerIcon,
  activity: PulseIcon,
  breakdown: UsersIcon,
};

/** The order chart types are offered in: current values first, then readings over time. */
const TYPE_ORDER: readonly WidgetType[] = [
  'kpi',
  'stat',
  'gauge',
  'radial',
  'thermometer',
  'level',
  'battery',
  'linear',
  'compass',
  'donut',
  'indicator',
  'line',
  'area',
  'bar',
  'state',
  'activity',
  'oee',
  'breakdown',
  'table',
  'map',
];

type WidgetTypeChipsProps = Pick<WidgetEditor, 'metrics' | 'metric'> & {
  value: WidgetType;
  onChange: (type: WidgetType) => void;
};

/**
 * Chart types as uniform tiles. A type that cannot show the chosen parameter is
 * dimmed, with the reason on hover or focus.
 */
export function WidgetTypeChips({ value, metrics, metric, onChange }: WidgetTypeChipsProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Chart type"
      className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5"
    >
      {TYPE_ORDER.map((type) => (
        <TypeTile
          key={type}
          type={type}
          selected={type === value}
          reason={unavailableReason(type, metrics, metric)}
          onSelect={() => onChange(type)}
        />
      ))}
    </div>
  );
}

type TypeTileProps = {
  type: WidgetType;
  selected: boolean;
  reason: string | null;
  onSelect: () => void;
};

function TypeTile({ type, selected, reason, onSelect }: TypeTileProps) {
  const Icon = TYPE_ICONS[type];

  const tile = (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-disabled={reason !== null}
      title={reason ? undefined : WIDGET_TYPE_LABELS[type].description}
      onClick={() => !reason && onSelect()}
      className={cn(
        'focus-visible:ring-ring/50 flex h-16 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border px-1 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px]',
        selected
          ? 'border-primary bg-primary/10 text-primary'
          : 'text-foreground hover:bg-muted/60 hover:border-foreground/20',
        reason && 'hover:border-border cursor-not-allowed opacity-45 hover:bg-transparent',
      )}
    >
      <Icon size={20} weight={selected ? 'fill' : 'regular'} aria-hidden="true" />
      <span className="w-full truncate text-center">{WIDGET_TYPE_LABELS[type].label}</span>
    </button>
  );

  if (!reason) {
    return tile;
  }

  // aria-disabled keeps the tile focusable, so the tooltip can explain why it is unavailable.
  return (
    <Tooltip>
      <TooltipTrigger asChild>{tile}</TooltipTrigger>
      <TooltipContent className="max-w-60">{reason}</TooltipContent>
    </Tooltip>
  );
}
