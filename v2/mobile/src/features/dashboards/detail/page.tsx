import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buildWidgetQuery, type AnalyticsBatchInput, type AnalyticsResult } from '@vizibble/shared/analytics';
import {
  shiftTimeRanges,
  timeRanges,
  type TimeRange,
  type Widget,
  type WidgetType,
} from '@vizibble/shared/dashboards';
import { activeThreshold, formatValue, formatValueParts, TIME_RANGE_LABELS } from '@vizibble/shared/format';

import { Card } from '@/shared/components/ui/card';
import { LineChart } from '@/shared/components/ui/line-chart';
import { BackButton } from '@/shared/components/ui/screen-header';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { useOrganisation } from '@/shared/context/organisation-context';
import { timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { fetchDashboardAnalytics } from '../shared/api';
import { useDashboard } from '../shared/hooks/use-dashboard-queries';

/** Ranges the phone only offers when the dashboard was saved with one. */
const HIDDEN_RANGES: ReadonlySet<TimeRange> = new Set(['custom', ...shiftTimeRanges]);

/** Widgets that show one value and fit two to a row. */
const COMPACT_TYPES: ReadonlySet<WidgetType> = new Set(['kpi', 'gauge', 'state']);

const CHART_TYPES: ReadonlySet<WidgetType> = new Set(['line', 'bar']);

/** Widgets that list one row per item; a single headline number would mislead. */
const LIST_TYPES: ReadonlySet<WidgetType> = new Set(['donut', 'table']);

/** Widgets the phone can't draw yet. */
const WEB_ONLY_TYPES: ReadonlySet<WidgetType> = new Set(['status', 'activity', 'oee', 'losses', 'breakdown']);

export function DashboardDetailPage() {
  const { dashboardId } = useLocalSearchParams<{ dashboardId: string }>();

  const { organisation } = useOrganisation();

  const insets = useSafeAreaInsets();

  const dashboardQuery = useDashboard(organisation?.id, dashboardId);

  const dashboard = dashboardQuery.data;

  const [pickedRange, setPickedRange] = useState<TimeRange>();

  const timeRange = pickedRange ?? dashboard?.time_range;

  const analyticsInput = useMemo<AnalyticsBatchInput | undefined>(() => {
    if (!dashboard || !timeRange) {
      return undefined;
    }
    const filters = {
      timeRange,
      timeFrom: dashboard.time_from?.toISOString() ?? null,
      timeTo: dashboard.time_to?.toISOString() ?? null,
    };

    const queries = dashboard.widgets.map((widget) =>
      buildWidgetQuery(
        widget.id,
        {
          ...widget,
          aggregation: widget.aggregation ?? undefined,
          time_from: widget.time_from?.toISOString() ?? null,
          time_to: widget.time_to?.toISOString() ?? null,
        },
        dashboard,
        filters,
      ),
    );

    return queries.length > 0 ? { queries } : undefined;
  }, [dashboard, timeRange]);

  const analyticsQuery = useQuery({
    queryKey: ['dashboard-analytics', organisation?.id, dashboardId, analyticsInput],
    enabled: Boolean(organisation?.id && analyticsInput),
    refetchInterval: 60_000,
    queryFn: ({ signal }) => fetchDashboardAnalytics(organisation!.id, analyticsInput!, signal),
  });

  const retry = () => {
    void dashboardQuery.refetch();
    void analyticsQuery.refetch();
  };

  // Phone order: top-to-bottom, then left-to-right, as laid out on the web grid.
  const widgets = [...(dashboard?.widgets ?? [])].sort((a, b) => a.y - b.y || a.x - b.x);

  const results = analyticsQuery.data?.results ?? [];

  return (
    <ScrollView
      className="flex-1 bg-mist"
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingTop: insets.top + 12,
        paddingBottom: insets.bottom + 28,
        flexGrow: 1,
      }}
      refreshControl={
        <RefreshControl
          onRefresh={retry}
          refreshing={dashboardQuery.isRefetching || analyticsQuery.isRefetching}
          tintColor={colors.brand}
        />
      }
    >
      <View className="mb-5 gap-4 px-1">
        <BackButton />
        <View className="gap-2">
          <Text className="text-3xl font-bold tracking-tight text-ink">{dashboard?.name ?? 'Dashboard'}</Text>
          {dashboard?.description ? (
            <Text className="text-sm leading-5 text-slate-500">{dashboard.description}</Text>
          ) : null}
          {analyticsQuery.dataUpdatedAt ? (
            <Text className="text-xs text-slate-500">
              Updated {timeAgo(new Date(analyticsQuery.dataUpdatedAt)).toLowerCase()}
            </Text>
          ) : null}
        </View>
        {dashboard && timeRange ? (
          <ScrollView contentContainerClassName="gap-2" horizontal showsHorizontalScrollIndicator={false}>
            {timeRanges
              .filter((range) => range === dashboard.time_range || !HIDDEN_RANGES.has(range))
              .map((range) => (
                <Pressable
                  key={range}
                  accessibilityRole="button"
                  accessibilityState={{ selected: range === timeRange }}
                  className={`min-h-[40px] justify-center rounded-full px-4 ${range === timeRange ? 'bg-ink' : 'bg-white'}`}
                  onPress={() => setPickedRange(range)}
                >
                  <Text
                    className={`text-xs font-semibold ${range === timeRange ? 'text-white' : 'text-slate-700'}`}
                  >
                    {TIME_RANGE_LABELS[range]}
                  </Text>
                </Pressable>
              ))}
          </ScrollView>
        ) : null}
      </View>

      {dashboardQuery.isPending ? (
        <LoadingState label="Loading dashboard…" />
      ) : dashboardQuery.isError ? (
        <EmptyState onRetry={retry} title="Couldn't load dashboard" />
      ) : widgets.length === 0 ? (
        <EmptyState description="Add widgets on the web to see live values here." title="No widgets yet" />
      ) : analyticsQuery.isError ? (
        <EmptyState onRetry={retry} title="Couldn't load live values" />
      ) : (
        <View className="flex-row flex-wrap justify-between gap-y-3">
          {widgets.map((widget) => (
            <View key={widget.id} style={{ width: COMPACT_TYPES.has(widget.type) ? '48.5%' : '100%' }}>
              <WidgetCard loading={analyticsQuery.isPending} results={results} widget={widget} />
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function WidgetCard({
  widget,
  results,
  loading,
}: {
  widget: Widget;
  results: AnalyticsResult[];
  loading: boolean;
}) {
  const primary =
    results.find((result) => result.id === widget.id) ??
    results.find((result) => result.id.startsWith(`${widget.id}:`));

  const values = primary?.values ?? [];

  const points = (primary?.series[0]?.points ?? []).filter((point) => typeof point.value === 'number');

  const latest =
    values.find((item) => item.value !== null)?.value ?? primary?.series[0]?.points.at(-1)?.value ?? null;

  const metric = primary?.metric ?? null;

  const compact = COMPACT_TYPES.has(widget.type);

  const headline = !(LIST_TYPES.has(widget.type) && values.length > 1);

  const { text, unit } = formatValueParts(latest, metric, widget);

  const threshold = typeof latest === 'number' ? activeThreshold(latest, widget.thresholds) : null;

  const rangePercent =
    typeof latest === 'number' &&
    widget.min_value !== null &&
    widget.max_value !== null &&
    widget.max_value > widget.min_value
      ? Math.min(
          100,
          Math.max(0, ((latest - widget.min_value) / (widget.max_value - widget.min_value)) * 100),
        )
      : null;

  return (
    <Card className="min-h-[124px] gap-2 p-4">
      <Text className="text-sm font-semibold text-slate-500" numberOfLines={compact ? 2 : 1}>
        {widget.title}
      </Text>
      {WEB_ONLY_TYPES.has(widget.type) ? (
        <Text className="text-sm text-slate-500">Open on the web to view this.</Text>
      ) : loading ? (
        <View className="mt-2 h-9 w-2/3 rounded-xl bg-mist" />
      ) : primary?.error ? (
        <Text className="text-sm text-rose-600">{primary.error}</Text>
      ) : (
        <>
          {headline ? (
            <View className="flex-row items-baseline gap-1">
              <Text
                accessibilityLiveRegion="polite"
                className={`font-light text-ink ${compact ? 'text-3xl' : 'text-4xl'}`}
                numberOfLines={1}
                style={
                  threshold ? { color: threshold.color } : widget.color ? { color: widget.color } : undefined
                }
              >
                {text}
              </Text>
              {unit ? <Text className="text-base text-slate-400">{unit}</Text> : null}
            </View>
          ) : null}
          {threshold?.label ? (
            <Text className="text-xs font-semibold" style={{ color: threshold.color }}>
              {threshold.label}
            </Text>
          ) : null}
          {rangePercent !== null ? (
            <View className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist">
              <View
                className="h-full rounded-full"
                style={{
                  backgroundColor: threshold?.color ?? widget.color ?? colors.brand,
                  width: `${rangePercent}%`,
                }}
              />
            </View>
          ) : null}
          {CHART_TYPES.has(widget.type) && points.length > 1 ? (
            <LineChart
              color={widget.color ?? colors.brand}
              format={(value) => formatValue(value, metric, widget)}
              points={points.map((point) => ({ t: point.t, value: point.value as number }))}
            />
          ) : null}
          {!compact && values.length > 1 ? (
            <View className="mt-1 gap-1.5 border-t border-line pt-3">
              {values.slice(0, 5).map((item, index) => (
                <View key={item.device_id ?? index} className="flex-row justify-between gap-3">
                  <Text className="flex-1 text-sm text-slate-500" numberOfLines={1}>
                    {item.device_name ?? 'All devices'}
                  </Text>
                  <Text className="text-sm font-semibold text-ink">
                    {formatValue(item.value, metric, widget)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </>
      )}
    </Card>
  );
}
