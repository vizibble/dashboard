import { bucketSizes, timeRanges } from '@vizibble/shared/dashboards';

import { WidgetSourceFields } from '@/app/pages/dashboards/shared/components/widget-editor/widget-source-fields';
import type { WidgetEditor } from '@/app/pages/dashboards/shared/hooks/use-widget-editor';
import { availableTimeRanges } from '@/app/pages/dashboards/shared/lib/dashboard-filters';
import { AGGREGATION_LABELS, BUCKET_SIZE_LABELS } from '@/app/pages/dashboards/shared/lib/labels';
import {
  canSplitByDevice,
  isRuleType,
  usesTimeIntervals,
} from '@/app/pages/dashboards/shared/lib/widget-capabilities';
import type { DashboardDetail } from '@/app/pages/dashboards/shared/types';
import { useHasShifts } from '@/app/pages/settings/shared/hooks/use-has-shifts';
import { CheckboxField } from '@/app/shared/components/builder/checkbox-field';
import { DateTimeField } from '@/app/shared/components/forms/date-time-field';
import { Field, FieldDescription, FieldLabel } from '@/app/shared/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { isOneOf } from '@/app/shared/utils/is-one-of';
import { TIME_RANGE_LABELS } from '@/app/shared/utils/time/time-ranges';

const FOLLOW_DASHBOARD = 'dashboard';

type WidgetDataFieldsProps = Pick<
  WidgetEditor,
  | 'values'
  | 'set'
  | 'metric'
  | 'aggregations'
  | 'sourceMode'
  | 'sources'
  | 'chooseSourceMode'
  | 'changeTimeRange'
> & {
  dashboard: DashboardDetail;
};

/** Which devices, over what time and how readings are combined. Only what applies to the chart type. */
export function WidgetDataFields({
  dashboard,
  values,
  set,
  metric,
  aggregations,
  sourceMode,
  sources,
  chooseSourceMode,
  changeTimeRange,
}: WidgetDataFieldsProps) {
  const hasShifts = useHasShifts();

  // Splitting only means something when more than one device records the parameter.
  const canSplit = canSplitByDevice(values.type) && (metric?.device_count ?? 0) > 1;

  return (
    <div className="grid gap-4">
      <WidgetSourceFields
        dashboard={dashboard}
        sourceMode={sourceMode}
        sources={sources}
        set={set}
        chooseSourceMode={chooseSourceMode}
      />

      {values.type !== 'map' && (
        <Field>
          <FieldLabel htmlFor="widget-range">Time period</FieldLabel>
          <Select
            value={values.time_range ?? FOLLOW_DASHBOARD}
            onValueChange={(value) =>
              value === FOLLOW_DASHBOARD
                ? changeTimeRange(null)
                : isOneOf(timeRanges, value) && changeTimeRange(value)
            }
          >
            <SelectTrigger id="widget-range" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={FOLLOW_DASHBOARD}>Same as dashboard</SelectItem>
              {availableTimeRanges(hasShifts, values.time_range).map((range) => (
                <SelectItem key={range} value={range}>
                  {TIME_RANGE_LABELS[range]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      {values.time_range === 'custom' && values.type !== 'map' && (
        <>
          <DateTimeField
            id="widget-from"
            label="From"
            value={values.time_from ?? null}
            onChange={(value) => set('time_from', value)}
          />
          <DateTimeField
            id="widget-to"
            label="To"
            value={values.time_to ?? null}
            onChange={(value) => set('time_to', value)}
          />
        </>
      )}

      {aggregations.length > 1 && !isRuleType(values.type) && (
        <Field>
          <FieldLabel htmlFor="widget-aggregation">Calculation</FieldLabel>
          <Select
            value={values.aggregation}
            onValueChange={(value) => isOneOf(aggregations, value) && set('aggregation', value)}
          >
            <SelectTrigger id="widget-aggregation" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {aggregations.map((aggregation) => (
                <SelectItem key={aggregation} value={aggregation}>
                  {AGGREGATION_LABELS[aggregation]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      {usesTimeIntervals(values.type) && values.aggregation !== 'raw' && (
        <Field>
          <FieldLabel htmlFor="widget-interval">Time interval</FieldLabel>
          <Select
            value={values.bucket_size ?? 'auto'}
            onValueChange={(value) => isOneOf(bucketSizes, value) && set('bucket_size', value)}
          >
            <SelectTrigger id="widget-interval" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {bucketSizes.map((size) => (
                <SelectItem key={size} value={size}>
                  {BUCKET_SIZE_LABELS[size]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>How readings are grouped along the time axis.</FieldDescription>
        </Field>
      )}

      {canSplit && (
        <CheckboxField
          id="widget-split"
          checked={values.split_by_device ?? true}
          onCheckedChange={(checked) => set('split_by_device', checked)}
        >
          {values.type === 'kpi' ? 'Separate value for each machine' : 'Separate line for each machine'}
        </CheckboxField>
      )}
    </div>
  );
}
