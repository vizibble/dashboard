import { shiftTimeRanges, timeRanges } from '@vizibble/shared/dashboards';

import type { DashboardDetail, DashboardFilters, TimeRange } from '@/app/pages/dashboards/shared/types';
import { isOneOf } from '@/app/shared/utils/is-one-of';

/** The filters a dashboard opens with: its saved time range and no location/device narrowing. */
export function filtersFromDashboard(dashboard: DashboardDetail): DashboardFilters {
  return {
    timeRange: dashboard.time_range,
    timeFrom: dashboard.time_from?.toISOString() ?? null,
    timeTo: dashboard.time_to?.toISOString() ?? null,
  };
}

/** True when a custom time range is chosen but its start or end is missing. */
export function isCustomRangeIncomplete(filters: DashboardFilters) {
  return filters.timeRange === 'custom' && (!filters.timeFrom || !filters.timeTo);
}

/** Polling interval used only while the live connection is down (and on public share pages). */
export const FALLBACK_POLL_SECONDS = 60;

/** Ranges that still move with time. Fixed past ranges never update. */
export function isLiveRange(timeRange: TimeRange) {
  return timeRange !== 'custom' && timeRange !== 'yesterday' && timeRange !== 'previous_shift';
}

/**
 * Time ranges to offer. Shift ranges only once the organisation has shifts, but a range that
 * is already selected always stays available so the picker can show it.
 */
export function availableTimeRanges(hasShifts: boolean, current?: TimeRange | null): TimeRange[] {
  return timeRanges.filter((range) => hasShifts || range === current || !isOneOf(shiftTimeRanges, range));
}
