import { widgetToInput } from '@/app/pages/dashboards/shared/lib/widget-input';
import { useQueryClient } from '@tanstack/react-query';
import { buildWidgetQuery } from '@vizibble/shared/analytics';
import type { TelemetryNotice } from '@vizibble/shared/dashboards';
import { useEffect, useMemo, useRef } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useDashboardLive } from '@/app/pages/dashboards/shared/hooks/use-dashboard-live';
import { useDashboardData } from '@/app/pages/dashboards/shared/hooks/use-dashboard-queries';
import {
  FALLBACK_POLL_SECONDS,
  isCustomRangeIncomplete,
  isLiveRange,
} from '@/app/pages/dashboards/shared/lib/dashboard-filters';
import { analyticsQueries } from '@/app/pages/dashboards/shared/queries';
import type {
  AnalyticsResult,
  DashboardDetail,
  DashboardFilters,
  TimeRange,
} from '@/app/pages/dashboards/shared/types';

/**
 * How often live updates may refetch, however fast readings arrive. Longer ranges draw coarser
 * buckets that barely move between readings, so refetching them every few seconds only costs
 * the database and redraws charts for nothing.
 */
const LIVE_REFETCH_MS: Partial<Record<TimeRange, number>> = {
  '1h': 2_000,
  current_shift: 5_000,
  '6h': 5_000,
  '24h': 15_000,
  today: 15_000,
  '7d': 60_000,
  this_week: 60_000,
  '30d': 120_000,
  this_month: 120_000,
};

const DEFAULT_LIVE_REFETCH_MS = 15_000;

/** Slowest the live refetch ever gets: the default window times this. */
const MAX_LIVE_REFETCH_FACTOR = 8;

/** Refetches the dashboard's data when new readings arrive, throttled to one refetch per window. */
function useThrottledRefetch(organisationId: string, windowMs: number) {
  const queryClient = useQueryClient();

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  return () => {
    if (timer.current) {
      return;
    }
    timer.current = setTimeout(() => {
      timer.current = null;
      void queryClient.invalidateQueries({ queryKey: analyticsQueries.dataKey(organisationId) });
    }, windowMs);
  };
}

/**
 * Every widget's data for the open dashboard. While the live connection is up, new readings
 * from the dashboard's devices trigger a refetch; while it's down, it polls every
 * FALLBACK_POLL_SECONDS. Fixed past ranges (yesterday, custom) never update.
 */
export function useDashboardResults(
  dashboard: DashboardDetail | undefined,
  filters: DashboardFilters | null,
) {
  const { organisation } = useOrganisationContext();

  const queries = useMemo(() => {
    if (!dashboard || !filters || isCustomRangeIncomplete(filters)) {
      return [];
    }

    return dashboard.widgets.map((widget) =>
      buildWidgetQuery(widget.id, widgetToInput(widget), dashboard, filters),
    );
  }, [dashboard, filters]);

  // Each widget's effective period (its own, else the dashboard's) decides whether it is live, and
  // the fastest live one sets the refresh pace. A "Last hour" widget on a "Yesterday" dashboard
  // still updates; a pinned "Yesterday" widget doesn't make a live dashboard refetch faster.
  const liveRanges = useMemo(
    () =>
      filters && dashboard
        ? dashboard.widgets
            .map((widget) => widget.time_range ?? filters.timeRange)
            .filter((range) => isLiveRange(range))
        : [],
    [dashboard, filters],
  );

  const liveRange = liveRanges.length > 0;

  const refetch = useThrottledRefetch(
    organisation.id,
    Math.min(
      DEFAULT_LIVE_REFETCH_MS * MAX_LIVE_REFETCH_FACTOR,
      ...liveRanges.map((range) => LIVE_REFETCH_MS[range] ?? DEFAULT_LIVE_REFETCH_MS),
    ),
  );

  const deviceIds = useRef<Set<string>>(new Set());

  const onNotice = (notice: TelemetryNotice) => {
    // Before the first results we can't tell which devices matter, so any reading counts.
    if (deviceIds.current.size === 0 || notice.device_ids.some((id) => deviceIds.current.has(id))) {
      refetch();
    }
  };

  const live = useDashboardLive(organisation.id, onNotice, liveRange && queries.length > 0);

  const { data, isFetching, isError } = useDashboardData(
    organisation.id,
    queries,
    liveRange && !live ? FALLBACK_POLL_SECONDS : 0,
  );

  const resultById = useMemo(
    () => new Map((data?.results ?? []).map((result) => [result.id, result])),
    [data],
  );

  useEffect(() => {
    deviceIds.current = resultDeviceIds(data?.results ?? []);
  }, [data]);

  return { resultById, isFetching, isError };
}

/** Every device a set of results draws from, including ones that sent nothing yet. */
function resultDeviceIds(results: AnalyticsResult[]): Set<string> {
  const ids = new Set<string>();

  for (const result of results) {
    for (const series of result.series) {
      if (series.device_id) {
        ids.add(series.device_id);
      }
    }
    for (const value of result.values) {
      if (value.device_id) {
        ids.add(value.device_id);
      }
    }
    for (const missing of result.missing) {
      ids.add(missing.device_id);
    }
  }

  return ids;
}
