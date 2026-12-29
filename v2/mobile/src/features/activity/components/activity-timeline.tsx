import type { Activity, DeviceState } from '@vizibble/shared/activity';
import { formatDuration, STATE_LABELS } from '@vizibble/shared/format';
import { Text, View } from 'react-native';

import { formatClock } from '@/shared/utils/format';

export const STATE_COLORS: Record<DeviceState, string> = {
  running: 'bg-emerald-500',
  idle: 'bg-amber-400',
  off: 'bg-rose-500',
};

const STATES = ['running', 'idle', 'off'] as const;

/** Running, idle and off as one bar, with the time spent in each. */
export function ActivityTimeline({ activity }: { activity: Activity }) {
  return (
    <View className="gap-2">
      <View className="h-7 flex-row overflow-hidden rounded-lg bg-mist">
        {activity.periods.map((period) => (
          <View
            key={period.from.toISOString()}
            className={STATE_COLORS[period.state]}
            style={{ flex: period.to.getTime() - period.from.getTime() }}
          />
        ))}
      </View>
      <View className="flex-row justify-between">
        <Text className="text-xs text-slate-500">{formatClock(activity.from)}</Text>
        <Text className="text-xs text-slate-500">{formatClock(activity.to)}</Text>
      </View>
      <View className="flex-row gap-3">
        {STATES.map((state) => (
          <View key={state} className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-1.5">
              <View className={`size-2 rounded-full ${STATE_COLORS[state]}`} />
              <Text className="text-xs text-slate-500">{STATE_LABELS[state]}</Text>
            </View>
            <Text className="text-lg font-light text-ink">{formatDuration(activity.totals[state])}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
