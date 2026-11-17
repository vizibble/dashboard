import { timeRanges } from '@vizibble/shared/dashboards';

import { DateTimeField } from '@/app/pages/dashboards/shared/components/fields/form-fields';
import { useDashboardWorkspace } from '@/app/pages/dashboards/shared/hooks/use-dashboard-workspace';
import { availableTimeRanges } from '@/app/pages/dashboards/shared/lib/dashboard-filters';
import { TIME_RANGE_LABELS } from '@/app/pages/dashboards/shared/lib/labels';
import { useHasShifts } from '@/app/pages/settings/shared/hooks/use-has-shifts';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { isOneOf } from '@/app/shared/utils/is-one-of';

/**
 * The dashboard's time range. Which devices each widget reads is set on the dashboard and in
 * the widget editor, so viewers only choose the period.
 */
export function DashboardFilterBar() {
  const { filters, setFilters: onChange } = useDashboardWorkspace();

  const hasShifts = useHasShifts();

  if (!filters) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={filters.timeRange}
        onValueChange={(value) => isOneOf(timeRanges, value) && onChange({ ...filters, timeRange: value })}
      >
        <SelectTrigger size="sm" className="w-40" aria-label="Time range">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {availableTimeRanges(hasShifts, filters.timeRange).map((range) => (
            <SelectItem key={range} value={range}>
              {TIME_RANGE_LABELS[range]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {filters.timeRange === 'custom' && (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-end gap-2 [&_input]:h-8 [&_label]:sr-only">
            <DateTimeField
              id="filter-from"
              label="From"
              value={filters.timeFrom}
              onChange={(value) => onChange({ ...filters, timeFrom: value })}
            />
            <DateTimeField
              id="filter-to"
              label="To"
              value={filters.timeTo}
              onChange={(value) => onChange({ ...filters, timeTo: value })}
            />
          </div>
          {filters.timeFrom && filters.timeTo && new Date(filters.timeFrom) >= new Date(filters.timeTo) && (
            <p className="text-destructive text-xs" role="alert">
              Start must be before end.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
