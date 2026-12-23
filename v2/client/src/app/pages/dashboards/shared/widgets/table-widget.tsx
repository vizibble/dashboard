import { useMemo } from 'react';

import { formatValue, thresholdColor } from '@/app/pages/dashboards/shared/lib/format';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/app/shared/components/ui/table';
import { formatTimestamp } from '@/app/shared/utils/time/format-date';

/** The newest readings the table shows; more would only cost rendering time. */
const MAX_ROWS = 200;

function tableRows(
  aggregation: WidgetViewProps['presentation']['aggregation'],
  result: WidgetViewProps['result'],
) {
  return aggregation === 'latest'
    ? result.values.map((value) => ({
        key: value.device_id ?? 'all',
        device: value.device_name,
        t: value.t,
        value: value.value,
      }))
    : result.series
        .flatMap((series) =>
          series.points.map((point) => ({
            key: `${series.device_id}-${point.t.getTime()}`,
            device: series.device_name,
            t: point.t,
            value: point.value,
          })),
        )
        .sort((a, b) => (b.t?.getTime() ?? 0) - (a.t?.getTime() ?? 0))
        .slice(0, MAX_ROWS);
}

/** Latest reading per device, or individual readings newest first. */
export function TableWidget({ presentation, result }: WidgetViewProps) {
  const tz = result.range.timezone;

  const rows = useMemo(() => tableRows(presentation.aggregation, result), [presentation.aggregation, result]);

  return (
    <div className="scrollbar-subtle @container -mx-4 h-full overflow-auto">
      <Table>
        <TableHeader className="bg-card sticky top-0 z-10 shadow-[0_1px_0_var(--border)]">
          <TableRow>
            <TableHead className="h-8 px-4 text-xs">Machine</TableHead>
            <TableHead className="hidden h-8 px-2 text-xs @[22rem]:table-cell">Time</TableHead>
            <TableHead className="h-8 px-4 text-right text-xs">{result.metric?.label ?? 'Value'}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const color =
              typeof row.value === 'number' ? thresholdColor(row.value, presentation.thresholds) : null;

            return (
              <TableRow key={row.key} className="even:bg-muted/30">
                <TableCell className="max-w-40 truncate px-4 py-1.5">{row.device}</TableCell>
                <TableCell className="text-muted-foreground hidden px-2 py-1.5 tabular-nums @[22rem]:table-cell">
                  {row.t ? formatTimestamp(row.t, tz) : 'No readings'}
                </TableCell>
                <TableCell className="px-4 py-1.5 text-right font-medium tabular-nums">
                  <span className="inline-flex items-center gap-1.5" style={color ? { color } : undefined}>
                    {color && (
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full"
                        style={{ background: color }}
                      />
                    )}
                    {formatValue(row.value, result.metric, presentation)}
                  </span>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
