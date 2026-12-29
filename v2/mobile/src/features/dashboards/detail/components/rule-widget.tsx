import { useQueries } from '@tanstack/react-query';
import type { Activity } from '@vizibble/shared/activity';
import type { AnalyticsResult } from '@vizibble/shared/analytics';
import type { TimeRange, WidgetType } from '@vizibble/shared/dashboards';
import { formatDuration, formatPercent, formatQty, STATE_LABELS } from '@vizibble/shared/format';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { ActivityTimeline, STATE_COLORS } from '@/features/activity/components/activity-timeline';
import { activityQuery } from '@/features/activity/hooks';
import { useOrganisation } from '@/shared/context/organisation-context';
import { formatDateTime } from '@/shared/utils/format';

/** Widgets drawn from running, idle and off time instead of a reading. */
const RULE_TYPES = ['status', 'activity', 'oee', 'losses', 'breakdown'] as const;

type RuleType = (typeof RULE_TYPES)[number];

export const isRuleType = (type: WidgetType): type is RuleType =>
  (RULE_TYPES as readonly WidgetType[]).includes(type);

const LIMIT = 5;

type DeviceActivity = { id: string; name: string; activity: Activity };

const VIEWS: Record<RuleType, (props: { rows: DeviceActivity[] }) => ReactNode> = {
  status: StatusView,
  activity: ActivityView,
  oee: OeeView,
  losses: LossesView,
  breakdown: BreakdownView,
};

export function RuleWidget({
  type,
  result,
  timeRange,
}: {
  type: RuleType;
  result: AnalyticsResult | undefined;
  timeRange: TimeRange;
}) {
  const { organisation } = useOrganisation();

  const devices = (result?.values ?? []).flatMap((value) =>
    value.device_id ? [{ id: value.device_id, name: value.device_name ?? '' }] : [],
  );

  const period = {
    timeRange,
    from: result?.range.from.toISOString(),
    to: result?.range.to.toISOString(),
  };

  const queries = useQueries({
    queries: devices.map((device) => activityQuery(organisation?.id, device.id, period)),
  });

  const rows = devices.flatMap((device, index) => {
    const activity = queries[index]?.data;

    return activity?.has_rule ? [{ ...device, activity }] : [];
  });

  if (rows.length === 0) {
    if (queries.some((query) => query.isPending)) {
      return <View className="mt-2 h-9 w-2/3 rounded-xl bg-mist" />;
    }

    return <Note>{queries.some((query) => query.isError) ? "Couldn't load this" : 'No activity yet'}</Note>;
  }

  const RuleView = VIEWS[type];

  return <RuleView rows={rows} />;
}

function Note({ children }: { children: string }) {
  return <Text className="text-sm text-slate-500">{children}</Text>;
}

const ORDER = ['idle', 'off', 'running'];

function StatusView({ rows }: { rows: DeviceActivity[] }) {
  const devices = rows
    .flatMap(({ id, name, activity }) => {
      const last = activity.periods.at(-1);

      return last ? [{ id, name, last }] : [];
    })
    .sort((a, b) => ORDER.indexOf(a.last.state) - ORDER.indexOf(b.last.state));

  return devices.map(({ id, name, last }) => (
    <View key={id} className="min-h-[32px] flex-row items-center gap-2">
      <View className={`size-2.5 rounded-full ${STATE_COLORS[last.state]}`} />
      <Text className="flex-1 text-sm text-ink" numberOfLines={1}>
        {name}
      </Text>
      <Text className="text-xs text-slate-500">
        {STATE_LABELS[last.state]} since {formatDateTime(last.from)}
      </Text>
    </View>
  ));
}

function ActivityView({ rows }: { rows: DeviceActivity[] }) {
  return (
    <View className="gap-5">
      {rows.map(({ id, name, activity }) => (
        <View key={id} className="gap-1.5">
          {rows.length > 1 ? <Text className="text-sm font-semibold text-ink">{name}</Text> : null}
          <ActivityTimeline activity={activity} />
        </View>
      ))}
    </View>
  );
}

const mean = (values: (number | null)[]) => {
  const known = values.filter((value) => value !== null);

  return known.length > 0 ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
};

/** OEE with the three parts that make it up; the mean across devices when there are several. */
function OeeView({ rows }: { rows: DeviceActivity[] }) {
  return (
    <View className="gap-3">
      <Text className="text-4xl font-light text-ink">
        {formatPercent(mean(rows.map((row) => row.activity.oee.oee)))}
      </Text>
      <View className="flex-row gap-3">
        {(['availability', 'performance', 'quality'] as const).map((key) => (
          <View key={key} className="flex-1">
            <Text className="text-xs capitalize text-slate-500">{key}</Text>
            <Text className="text-lg font-light text-ink">
              {formatPercent(mean(rows.map((row) => row.activity.oee[key])))}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

type Loss = { reason: string; amount: number };

function LossesView({ rows }: { rows: DeviceActivity[] }) {
  const stopped = rows.flatMap(({ activity }) =>
    activity.losses.map(({ reason, seconds }) => ({ reason, amount: seconds })),
  );

  const rejected = rows.flatMap(({ activity }) =>
    activity.rejects_by_reason.map(({ reason, quantity }) => ({ reason, amount: quantity })),
  );

  return (
    <View className="gap-4">
      <LossList format={formatDuration} losses={stopped} title="Time lost" />
      <LossList format={(amount) => formatQty(amount)} losses={rejected} title="Pieces rejected" />
    </View>
  );
}

/** The same reason across devices added up, biggest first. */
function LossList({
  title,
  losses,
  format,
}: {
  title: string;
  losses: Loss[];
  format: (amount: number) => string;
}) {
  const totals = new Map<string, number>();

  for (const { reason, amount } of losses) {
    totals.set(reason, (totals.get(reason) ?? 0) + amount);
  }
  const top = [...totals]
    .filter(([, amount]) => amount > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, LIMIT);

  return (
    <View className="gap-2">
      <Text className="text-sm font-semibold text-ink">{title}</Text>
      {top.length === 0 ? <Note>None</Note> : null}
      {top.map(([reason, amount]) => (
        <View key={reason} className="gap-1">
          <ValueRow label={reason} value={format(amount)} />
          <View className="h-1.5 overflow-hidden rounded-full bg-mist">
            <View
              className="h-full rounded-full bg-amber-400"
              style={{ width: `${(amount / top[0][1]) * 100}%` }}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Output and running time per operator, item or other job detail. */
function BreakdownView({ rows }: { rows: DeviceActivity[] }) {
  const groups = new Map<string, Map<string, { running: number; produced: number | null }>>();

  for (const { label, value, running, produced } of rows.flatMap(({ activity }) => activity.by_context)) {
    const values = groups.get(label) ?? new Map<string, { running: number; produced: number | null }>();

    const total = values.get(value) ?? { running: 0, produced: null };

    values.set(value, {
      running: total.running + running,
      produced: produced === null ? total.produced : (total.produced ?? 0) + produced,
    });
    groups.set(label, values);
  }

  if (groups.size === 0) {
    return <Note>No job details in this period</Note>;
  }

  return (
    <View className="gap-4">
      {[...groups].map(([label, values]) => (
        <View key={label} className="gap-2">
          <Text className="text-sm font-semibold text-ink">{label}</Text>
          {[...values]
            .sort(([, a], [, b]) => (b.produced ?? 0) - (a.produced ?? 0) || b.running - a.running)
            .slice(0, LIMIT)
            .map(([value, { running, produced }]) => (
              <ValueRow
                key={value}
                label={value}
                value={
                  produced === null
                    ? `${formatDuration(running)} running`
                    : `${formatQty(Math.round(produced))} made in ${formatDuration(running)}`
                }
              />
            ))}
        </View>
      ))}
    </View>
  );
}

export function ValueRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View className="flex-row justify-between gap-3">
      <Text className="flex-1 text-sm text-slate-500" numberOfLines={1}>
        {label}
      </Text>
      <Text className="text-sm font-semibold text-ink" style={color ? { color } : undefined}>
        {value}
      </Text>
    </View>
  );
}
