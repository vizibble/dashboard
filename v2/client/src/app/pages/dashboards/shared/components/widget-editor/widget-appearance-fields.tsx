import { CheckboxField, NumberField } from '@/app/pages/dashboards/shared/components/fields/form-fields';
import { ThresholdsEditor } from '@/app/pages/dashboards/shared/components/widget-editor/thresholds-editor';
import type { WidgetEditor } from '@/app/pages/dashboards/shared/hooks/use-widget-editor';
import {
  hasValueRange,
  isNumericMetric,
  isTimeSeries,
} from '@/app/pages/dashboards/shared/lib/widget-capabilities';
import type { WidgetType } from '@/app/pages/dashboards/shared/types';
import { Button } from '@/app/shared/components/ui/button';
import { ColorPicker } from '@/app/shared/components/ui/color-picker';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

const COLOURED_TYPES: readonly WidgetType[] = [
  'kpi',
  'stat',
  'gauge',
  'radial',
  'thermometer',
  'level',
  'battery',
  'linear',
  'compass',
  'line',
  'area',
  'bar',
];

type AppearanceFieldsProps = Pick<WidgetEditor, 'values' | 'set' | 'metric'>;

/** Which appearance settings apply to the chart type and the kind of value. */
function appearanceOptions({ values, metric }: Pick<AppearanceFieldsProps, 'values' | 'metric'>) {
  const { type, aggregation } = values;

  const numeric = isNumericMetric(metric);

  const hasPlot = type !== 'map';

  return {
    decimals: numeric && hasPlot && type !== 'state',
    colour: numeric && COLOURED_TYPES.includes(type),
    range: numeric && hasValueRange(type),
    thresholds: numeric && hasPlot,
    labels: metric?.data_type === 'boolean' && hasPlot,
    unit: Boolean(metric?.symbol) && hasPlot && type !== 'state',
    legend: isTimeSeries(type) || type === 'state' || type === 'donut',
    compare: type === 'kpi' && aggregation !== 'latest' && aggregation !== 'raw',
  };
}

/** Whether there is anything to show, so an empty section can be hidden. */
export function hasAppearanceFields(props: Pick<AppearanceFieldsProps, 'values' | 'metric'>) {
  return Object.values(appearanceOptions(props)).some(Boolean);
}

/** Only the settings that apply to the selected chart type and parameter. */
export function WidgetAppearanceFields({ values, set, metric }: AppearanceFieldsProps) {
  const options = appearanceOptions({ values, metric });

  const rangeLabel = isTimeSeries(values.type) ? 'Axis range' : 'Range';

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {options.decimals && (
        <Field>
          <FieldLabel htmlFor="widget-decimals">Decimal places</FieldLabel>
          <Select
            value={values.decimals == null ? '' : String(values.decimals)}
            onValueChange={(value) => set('decimals', Number(value))}
          >
            <SelectTrigger id="widget-decimals" className="w-full">
              <SelectValue placeholder="Choose" />
            </SelectTrigger>
            <SelectContent>
              {[0, 1, 2, 3, 4].map((count) => (
                <SelectItem key={count} value={String(count)}>
                  {count}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      {options.colour && (
        <Field>
          <FieldLabel htmlFor="widget-color">Chart colour</FieldLabel>
          <div className="flex items-center gap-2">
            <ColorPicker
              id="widget-color"
              aria-label="Chart colour"
              value={values.color ?? '#3fafd5'}
              onChange={(color) => set('color', color)}
              className="w-32"
            />
            {values.color && (
              <Button type="button" variant="ghost" size="sm" onClick={() => set('color', null)}>
                Use default colour
              </Button>
            )}
          </div>
        </Field>
      )}

      {options.range && (
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">{rangeLabel}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              id="widget-min"
              label="Minimum value"
              value={values.min_value ?? null}
              onChange={(value) => set('min_value', value)}
            />
            <NumberField
              id="widget-max"
              label="Maximum value"
              value={values.max_value ?? null}
              onChange={(value) => set('max_value', value)}
            />
          </div>
        </fieldset>
      )}

      {options.labels && (
        <>
          <Field>
            <FieldLabel htmlFor="widget-true">Text when on</FieldLabel>
            <Input
              id="widget-true"
              placeholder="On"
              value={values.true_label ?? ''}
              maxLength={40}
              onChange={(event) => set('true_label', event.target.value || null)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="widget-false">Text when off</FieldLabel>
            <Input
              id="widget-false"
              placeholder="Off"
              value={values.false_label ?? ''}
              maxLength={40}
              onChange={(event) => set('false_label', event.target.value || null)}
            />
          </Field>
        </>
      )}

      {options.thresholds && (
        <div className="sm:col-span-2">
          <ThresholdsEditor
            thresholds={values.thresholds ?? []}
            onChange={(thresholds) => set('thresholds', thresholds)}
          />
        </div>
      )}

      {(options.unit || options.legend || options.compare) && (
        <div className="flex flex-wrap gap-4 sm:col-span-2">
          {options.unit && (
            <CheckboxField
              id="widget-show-unit"
              className="w-auto"
              checked={values.show_unit ?? true}
              onCheckedChange={(checked) => set('show_unit', checked)}
            >
              Show unit ({metric?.symbol})
            </CheckboxField>
          )}
          {options.legend && (
            <CheckboxField
              id="widget-show-legend"
              className="w-auto"
              checked={values.show_legend ?? true}
              onCheckedChange={(checked) => set('show_legend', checked)}
            >
              Show legend
            </CheckboxField>
          )}
          {options.compare && (
            <CheckboxField
              id="widget-compare-previous"
              className="w-auto"
              checked={values.compare_previous ?? true}
              onCheckedChange={(checked) => set('compare_previous', checked)}
            >
              Compare with the previous period
            </CheckboxField>
          )}
        </div>
      )}
    </div>
  );
}
