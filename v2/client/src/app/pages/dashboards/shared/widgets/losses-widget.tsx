import { formatDuration, formatQty } from '@/app/pages/activity/shared/lib/format';
import { useWidgetActivities } from '@/app/pages/dashboards/shared/hooks/use-widget-activities';
import { RuleState } from '@/app/pages/dashboards/shared/widgets/rule-state';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';

type Row = { reason: string; amount: number };

/** The same reason across machines added up, biggest first. */
function topReasons(rows: Row[]) {
  const totals = new Map<string, number>();

  for (const { reason, amount } of rows) {
    totals.set(reason, (totals.get(reason) ?? 0) + amount);
  }

  return [...totals]
    .map(([reason, amount]) => ({ reason, amount }))
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);
}

function Bars({ title, rows, format }: { title: string; rows: Row[]; format: (amount: number) => string }) {
  const largest = rows[0]?.amount ?? 0;

  return (
    <section className="space-y-2">
      <h4 className="text-xs font-medium">{title}</h4>
      {rows.length === 0 && <p className="text-muted-foreground text-xs">Nothing in this period.</p>}
      {rows.map((row) => (
        <div key={row.reason} className="space-y-1 text-xs">
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground truncate">{row.reason}</span>
            <span className="shrink-0 font-semibold tabular-nums">{format(row.amount)}</span>
          </div>
          <div className="bg-muted h-1.5 rounded-full">
            <div
              className="h-full rounded-full bg-amber-400"
              style={{ width: `${(row.amount / largest) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </section>
  );
}

/** Where time and pieces are being lost, over the widget's machines and period. */
export function LossesWidget({ result }: WidgetViewProps) {
  const { rows, isPending, error } = useWidgetActivities(result);

  const ruled = rows.filter((row) => row.activity.has_rule);

  if (isPending || error || ruled.length === 0) {
    return <RuleState isPending={isPending} error={error} />;
  }

  const stopped = ruled.flatMap(({ activity }) =>
    activity.losses.map((loss) => ({ reason: loss.reason, amount: loss.seconds })),
  );

  const rejected = ruled.flatMap(({ activity }) =>
    activity.rejects_by_reason.map((item) => ({ reason: item.reason, amount: item.quantity })),
  );

  return (
    <div className="scrollbar-subtle grid h-full content-start gap-4 overflow-y-auto @md:grid-cols-2">
      <Bars title="Time lost" rows={topReasons(stopped)} format={formatDuration} />
      <Bars title="Pieces rejected" rows={topReasons(rejected)} format={(amount) => formatQty(amount)} />
    </div>
  );
}
