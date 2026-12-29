import type { DiscoveredMetric, SummaryValue } from '@vizibble/shared/analytics';
import { formatValue, formatValueParts } from '@vizibble/shared/format';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/shared/components/ui/card';
import { Icon } from '@/shared/components/ui/icon';
import { LineChart } from '@/shared/components/ui/line-chart';
import { EmptyState } from '@/shared/components/ui/state-view';
import { useOrganisation } from '@/shared/context/organisation-context';
import { isRecent, timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { useLatestReadings, useMetrics, useReadingTrend } from '../../shared/hooks';

const PLAIN = { decimals: null, show_unit: true, true_label: null, false_label: null, aggregation: null };

/** The newest value of everything the device measures. Tapping a number opens its last 24 hours. */
export function ReadingsCard({ deviceId }: { deviceId: string }) {
  const { organisation } = useOrganisation();

  const metricsQuery = useMetrics(organisation?.id, deviceId);

  const readingsQuery = useLatestReadings(organisation?.id, deviceId, metricsQuery.data);

  const [open, setOpen] = useState<string>();

  if (metricsQuery.isError || readingsQuery.isError) {
    return (
      <EmptyState
        onRetry={() => void (metricsQuery.isError ? metricsQuery : readingsQuery).refetch()}
        title="Couldn't load readings"
      />
    );
  }
  if (metricsQuery.isPending || (metricsQuery.data.length > 0 && readingsQuery.isPending)) {
    return <Card className="h-32" />;
  }

  const readings = metricsQuery.data.flatMap((metric) => {
    const reading = readingsQuery.data?.get(metric.key);

    return reading && reading.value !== null ? [{ metric, reading }] : [];
  });

  if (readings.length === 0) {
    return <EmptyState icon="devices" title="No recent readings" />;
  }

  return (
    <Card className="p-1.5">
      <Text className="px-3.5 pb-1 pt-3 text-base font-bold text-ink">Latest readings</Text>
      {readings.map(({ metric, reading }) => (
        <ReadingRow
          key={metric.key}
          deviceId={deviceId}
          metric={metric}
          onPress={() => setOpen(open === metric.key ? undefined : metric.key)}
          open={open === metric.key}
          reading={reading}
        />
      ))}
    </Card>
  );
}

function ReadingRow({
  deviceId,
  metric,
  reading,
  open,
  onPress,
}: {
  deviceId: string;
  metric: DiscoveredMetric;
  reading: SummaryValue;
  open: boolean;
  onPress: () => void;
}) {
  const hasTrend = metric.data_type === 'number' || metric.data_type === 'integer';

  const { text, unit } = formatValueParts(reading.value, metric, PLAIN);

  const isOld = reading.t && !isRecent(reading.t);

  return (
    <View>
      <Pressable
        accessibilityHint={hasTrend ? 'Shows the last 24 hours' : undefined}
        accessibilityRole={hasTrend ? 'button' : undefined}
        accessibilityState={hasTrend ? { expanded: open } : undefined}
        className="min-h-[54px] flex-row items-center gap-3 rounded-xl px-3.5 py-2 active:bg-mist"
        disabled={!hasTrend}
        onPress={onPress}
      >
        <View className="flex-1">
          <Text className="text-sm font-semibold text-ink">{metric.label}</Text>
          {isOld ? <Text className="text-xs text-slate-500">{timeAgo(reading.t)}</Text> : null}
        </View>
        <View className="max-w-[55%] flex-row items-baseline gap-1">
          <Text className="shrink text-right text-2xl font-light text-ink">{text}</Text>
          {unit ? <Text className="text-sm text-slate-500">{unit}</Text> : null}
        </View>
        <View className="w-3.5">
          {hasTrend ? (
            <Icon color={colors.placeholder} name={open ? 'chevronDown' : 'chevronRight'} size={14} />
          ) : null}
        </View>
      </Pressable>
      {open ? <Trend deviceId={deviceId} metric={metric} /> : null}
    </View>
  );
}

function Trend({ deviceId, metric }: { deviceId: string; metric: DiscoveredMetric }) {
  const { organisation } = useOrganisation();

  const trendQuery = useReadingTrend(organisation?.id, deviceId, metric);

  const points = (trendQuery.data?.results[0]?.series[0]?.points ?? []).flatMap(({ t, value }) =>
    typeof value === 'number' ? [{ t, value }] : [],
  );

  return (
    <View className="px-3.5 pb-3">
      <Text className="text-xs font-semibold text-slate-500">
        {metric.is_counter || metric.adds_up ? 'Added over the last 24 hours' : 'Last 24 hours'}
      </Text>
      {trendQuery.isPending ? (
        <View className="mt-2 h-24 rounded-xl bg-mist" />
      ) : points.length > 1 ? (
        <LineChart
          color={colors.brand}
          format={(value) => formatValue(value, metric, PLAIN)}
          points={points}
        />
      ) : (
        <Text className="mt-1 text-sm text-slate-500">
          {trendQuery.isError ? "Couldn't load the chart" : 'Not enough readings for a chart'}
        </Text>
      )}
    </View>
  );
}
