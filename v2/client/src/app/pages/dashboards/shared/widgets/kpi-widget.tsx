import { formatValue, formatValueParts, thresholdColor } from '@/app/pages/dashboards/shared/lib/format';
import type { SummaryValue } from '@/app/pages/dashboards/shared/types';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { DeltaBadge, ValueText } from '@/app/pages/dashboards/shared/widgets/value-text';
import { formatRelative } from '@/app/shared/utils/time/format-date';

/** One headline number, or a compact list when the widget is split by device. */
export function KpiWidget({ presentation, result }: WidgetViewProps) {
  if (result.values.length > 1) {
    return (
      <ul className="scrollbar-subtle -mx-1.5 flex h-full flex-col divide-y overflow-y-auto">
        {result.values.map((item) => {
          const color = colorOf(item, presentation);

          const { text, unit } = formatValueParts(item.value, result.metric, presentation);

          return (
            <li
              key={item.device_id ?? 'all'}
              className="hover:bg-muted/50 flex items-center justify-between gap-3 rounded-sm p-1.5 text-sm transition-colors"
            >
              <span className="text-muted-foreground flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className="bg-muted-foreground/30 size-1.5 shrink-0 rounded-full"
                  style={color ? { background: color } : undefined}
                />
                <span className="truncate">{item.device_name}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums" style={{ color: color ?? undefined }}>
                {text}
                {unit && <span className="text-muted-foreground ml-0.5 text-xs font-normal">{unit}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }

  const item = result.values[0];

  const value = item?.value ?? null;

  const delta =
    typeof value === 'number' && typeof item?.previous === 'number' ? value - item.previous : null;

  const { text, unit } = formatValueParts(value, result.metric, presentation);

  return (
    <div className="@container flex h-full flex-col justify-center gap-2">
      <ValueText
        text={text}
        unit={unit}
        color={(item && colorOf(item, presentation)) ?? presentation.color}
      />
      <KpiFooter item={item} delta={delta} presentation={presentation} metric={result.metric} />
    </div>
  );
}

type KpiFooterProps = {
  item: SummaryValue | undefined;
  delta: number | null;
  presentation: WidgetViewProps['presentation'];
  metric: WidgetViewProps['result']['metric'];
};

/** Change from the previous period, else when the reading arrived, else why there's no comparison. */
function KpiFooter({ item, delta, presentation, metric }: KpiFooterProps) {
  if (delta !== null) {
    const previous = item?.previous;

    // A percentage reads faster than an absolute change, but only means something from a non-zero base.
    const percent =
      typeof previous === 'number' && previous !== 0
        ? ` (${Math.abs((delta / previous) * 100).toFixed(1)}%)`
        : '';

    return (
      <p className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
        <DeltaBadge delta={delta} label={`${formatValue(Math.abs(delta), metric, presentation)}${percent}`} />
        vs previous period
      </p>
    );
  }
  if (item?.t) {
    return <p className="text-muted-foreground text-xs">Updated {formatRelative(item.t)}</p>;
  }
  if (item && item.previous === null && item.value !== null) {
    return <p className="text-muted-foreground text-xs">No readings in the previous period</p>;
  }

  return null;
}

function colorOf(item: SummaryValue, presentation: WidgetViewProps['presentation']) {
  return typeof item.value === 'number' ? thresholdColor(item.value, presentation.thresholds) : null;
}
