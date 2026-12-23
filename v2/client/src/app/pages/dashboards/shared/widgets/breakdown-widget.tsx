import type { Activity } from '@vizibble/shared/activity';
import { useState } from 'react';

import { useWidgetActivities } from '@/app/pages/dashboards/shared/hooks/use-widget-activities';
import { RuleState } from '@/app/pages/dashboards/shared/widgets/rule-state';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { Button } from '@/app/shared/components/ui/button';

/** The button last picked, kept on this device only. */
const storageKey = (widgetId: string) => `breakdown:${widgetId}`;

function savedChoice(widgetId: string) {
  try {
    return window.localStorage.getItem(storageKey(widgetId)) ?? '';
  } catch {
    return '';
  }
}

/** Order of the built-in details; the organisation's own follow. */
const ORDER = ['item', 'operator'];

const rank = (key: string) => (ORDER.includes(key) ? ORDER.indexOf(key) : ORDER.length);

const count = (value: number) => Math.round(value).toLocaleString('en-IN');

const hours = (seconds: number) => (seconds / 3600).toLocaleString('en-IN', { maximumFractionDigits: 1 });

type Total = { running: number; produced: number | null; rejected: number };

/** Adds up each value of each job detail across the widget's machines. */
function totalsByKey(activities: Activity[]) {
  const keys = new Map<string, { label: string; values: Map<string, Total> }>();

  for (const { by_context } of activities) {
    for (const { key, label, value, running, produced, rejected } of by_context) {
      const group = keys.get(key) ?? { label, values: new Map<string, Total>() };

      const row: Total = group.values.get(value) ?? { running: 0, produced: null, rejected: 0 };

      row.running += running;
      row.rejected += rejected;
      if (produced !== null) {
        row.produced = (row.produced ?? 0) + produced;
      }
      group.values.set(value, row);
      keys.set(key, group);
    }
  }

  return keys;
}

/** Running time and output per operator, item or any other job detail, overtime included. */
export function BreakdownWidget({ result }: WidgetViewProps) {
  const { rows, isPending, error } = useWidgetActivities(result);

  const [chosen, setChosen] = useState(() => savedChoice(result.id));

  const choose = (name: string) => {
    setChosen(name);
    try {
      window.localStorage.setItem(storageKey(result.id), name);
    } catch {
      // Storage is optional.
    }
  };

  const ruled = rows.filter((row) => row.activity.has_rule);

  if (isPending || error || ruled.length === 0) {
    return <RuleState isPending={isPending} error={error} />;
  }

  const keys = [...totalsByKey(ruled.map((row) => row.activity))].sort(([a], [b]) => rank(a) - rank(b));

  const [key, group] = keys.find(([name]) => name === chosen) ?? keys[0] ?? [];

  if (!group) {
    return (
      <p className="text-muted-foreground flex h-full items-center justify-center text-center text-sm">
        No running time with job details in this period.
      </p>
    );
  }

  const values = [...group.values].sort(
    ([, a], [, b]) => (b.produced ?? 0) - (a.produced ?? 0) || b.running - a.running,
  );

  const scrapped = values.some(([, row]) => row.rejected > 0);

  const counted = values.some(([, row]) => row.produced !== null);

  const largest = Math.max(1, ...values.map(([, row]) => (counted ? (row.produced ?? 0) : row.running)));

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {keys.length > 1 && (
        <div role="group" aria-label="Compare by" className="flex flex-wrap gap-1">
          {keys.map(([name, item]) => (
            <Button
              key={name}
              size="sm"
              variant={name === key ? 'default' : 'outline'}
              aria-pressed={name === key}
              onClick={() => choose(name)}
            >
              {item.label}
            </Button>
          ))}
        </div>
      )}
      <div className="scrollbar-subtle min-h-0 flex-1 overflow-auto">
        <table className="w-full text-sm tabular-nums">
          <thead className="text-muted-foreground text-xs">
            <tr>
              <th className="py-1 text-left font-medium">{group.label}</th>
              {counted && <th className="py-1 pl-3 text-right font-medium">Made</th>}
              {scrapped && <th className="py-1 pl-3 text-right font-medium">Rejected</th>}
              <th className="py-1 pl-3 text-right font-medium">Hours</th>
              {counted && <th className="py-1 pl-3 text-right font-medium">Per hour</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {values.map(([value, row]) => (
              <tr key={value}>
                <td className="w-full max-w-0 py-1.5">
                  <span className="block truncate">{value}</span>
                  <span
                    aria-hidden="true"
                    className="bg-primary mt-1 block h-1.5 rounded"
                    style={{ width: `${((counted ? (row.produced ?? 0) : row.running) / largest) * 100}%` }}
                  />
                </td>
                {counted && <td className="py-1.5 pl-3 text-right">{count(row.produced ?? 0)}</td>}
                {scrapped && <td className="py-1.5 pl-3 text-right">{count(row.rejected)}</td>}
                <td className="py-1.5 pl-3 text-right">{hours(row.running)}</td>
                {counted && (
                  <td className="py-1.5 pl-3 text-right">
                    {row.running > 0 ? count(((row.produced ?? 0) * 3600) / row.running) : '–'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
