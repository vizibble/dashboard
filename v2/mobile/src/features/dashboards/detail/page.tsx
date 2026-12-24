import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  buildWidgetQuery,
  type AnalyticsBatchInput,
  type AnalyticsResult,
} from '@vizibble/shared/analytics';
import type { Widget, WidgetType } from '@vizibble/shared/dashboards';

import { Card } from '@/shared/components/ui/card';
import { Icon } from '@/shared/components/ui/icon';
import { BackButton } from '@/shared/components/ui/screen-header';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { useOrganisation } from '@/shared/context/organisation-context';
import { timeAgo, timeRangeLabel } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { fetchDashboardAnalytics } from '../shared/api';
import { useDashboard } from '../shared/hooks/use-dashboard-queries';

/** Widgets that show one value and fit two to a row. */
const COMPACT_TYPES: ReadonlySet<WidgetType> = new Set([
  'kpi',
  'stat',
  'gauge',
  'radial',
  'thermometer',
  'level',
  'battery',
  'linear',
  'compass',
  'indicator',
  'state',
]);

const CHART_TYPES: ReadonlySet<WidgetType> = new Set(['line', 'area', 'bar']);

export function DashboardDetailPage() {
  const { dashboardId } = useLocalSearchParams<{ dashboardId: string }>();

  const { organisation } = useOrganisation();

  const insets = useSafeAreaInsets();

  const dashboardQuery = useDashboard(organisation?.id, dashboardId);

  const dashboard = dashboardQuery.data;

  const analyticsInput = useMemo<AnalyticsBatchInput | undefined>(() => {
    if (!dashboard) {
      return undefined;
    }
    const filters = {
      timeRange: dashboard.time_range,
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
  }, [dashboard]);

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
      className="flex-1 bg-mist dark:bg-slate-950"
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
          <Text className="text-3xl font-bold tracking-tight text-ink dark:text-slate-100">
            {dashboard?.name ?? 'Dashboard'}
          </Text>
          {dashboard?.description ? (
            <Text className="text-sm leading-5 text-slate-500 dark:text-slate-400">
              {dashboard.description}
            </Text>
          ) : null}
          {dashboard ? (
            <View className="flex-row flex-wrap items-center gap-2">
              <View className="flex-row items-center gap-1.5 rounded-full bg-white px-3 py-1.5 dark:bg-slate-900">
                <Icon color={colors.brand} name="clock" size={12} />
                <Text className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {timeRangeLabel(dashboard.time_range)}
                </Text>
              </View>
              {analyticsQuery.dataUpdatedAt ? (
                <Text className="text-xs text-slate-400">
                  Updated {timeAgo(new Date(analyticsQuery.dataUpdatedAt)).toLowerCase()}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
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

  const latest = values.find((item) => item.value !== null)?.value ?? points.at(-1)?.value ?? null;

  const unit = widget.show_unit
    ? (primary?.metric?.symbol ?? primary?.metric?.unit ?? '')
    : '';

  const compact = COMPACT_TYPES.has(widget.type);

  const threshold =
    typeof latest === 'number'
      ? [...widget.thresholds].sort((a, b) => b.value - a.value).find((item) => latest >= item.value)
      : undefined;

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
      <Text
        className="text-sm font-semibold text-slate-500 dark:text-slate-400"
        numberOfLines={compact ? 2 : 1}
      >
        {widget.title}
      </Text>
      {loading ? (
        <View className="mt-2 h-9 w-2/3 rounded-xl bg-mist dark:bg-slate-800" />
      ) : primary?.error ? (
        <Text className="text-sm text-rose-600 dark:text-rose-400">{primary.error}</Text>
      ) : (
        <>
          <View className="flex-row items-baseline gap-1">
            <Text
              accessibilityLiveRegion="polite"
              className={`font-light text-ink dark:text-slate-100 ${compact ? 'text-3xl' : 'text-4xl'}`}
              numberOfLines={1}
              style={
                threshold ? { color: threshold.color } : widget.color ? { color: widget.color } : undefined
              }
            >
              {formatValue(latest, widget)}
            </Text>
            {unit && typeof latest === 'number' ? (
              <Text className="text-base text-slate-400">{unit}</Text>
            ) : null}
          </View>
          {threshold?.label ? (
            <Text className="text-xs font-semibold" style={{ color: threshold.color }}>
              {threshold.label}
            </Text>
          ) : null}
          {rangePercent !== null ? (
            <View className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist dark:bg-slate-800">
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
            <Sparkline
              color={widget.color ?? colors.brand}
              values={points.map((point) => point.value as number)}
            />
          ) : null}
          {!compact && values.length > 1 ? (
            <View className="mt-1 gap-1.5 border-t border-line pt-3 dark:border-slate-800">
              {values.slice(0, 5).map((item, index) => (
                <View key={item.device_id ?? index} className="flex-row justify-between gap-3">
                  <Text className="flex-1 text-sm text-slate-500 dark:text-slate-400" numberOfLines={1}>
                    {item.device_name ?? 'All devices'}
                  </Text>
                  <Text className="text-sm font-semibold text-ink dark:text-slate-100">
                    {formatValue(item.value, widget)}
                    {unit && typeof item.value === 'number' ? ` ${unit}` : ''}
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

/** Small bar chart of the most recent points. */
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const recent = values.slice(-40);

  const min = Math.min(...recent);

  const span = Math.max(...recent) - min || 1;

  return (
    <View accessibilityElementsHidden className="mt-2 h-14 flex-row items-end gap-[2px]">
      {recent.map((value, index) => (
        <View
          key={index}
          className="flex-1 rounded-sm"
          style={{
            backgroundColor: color,
            height: `${12 + ((value - min) / span) * 88}%`,
            opacity: index === recent.length - 1 ? 1 : 0.35,
          }}
        />
      ))}
    </View>
  );
}

function formatValue(value: number | string | boolean | null | undefined, widget: Widget) {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'boolean') {
    return value ? (widget.true_label ?? 'On') : (widget.false_label ?? 'Off');
  }
  if (typeof value === 'number') {
    return value.toLocaleString(undefined, { maximumFractionDigits: widget.decimals ?? 2 });
  }

  return value;
}
