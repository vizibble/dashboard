import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { bucketSizes } from '@vizibble/shared/dashboards';
import { chartAggregations, reportChartTypes, summaryAggregations } from '@vizibble/shared/reports';

import { AGGREGATION_LABELS, BUCKET_SIZE_LABELS } from '@/app/pages/dashboards/shared/lib/labels';
import { CheckboxField } from '@/app/pages/reports/builder/components/fields/checkbox-field';
import { MetricSelect } from '@/app/pages/reports/builder/components/fields/metric-select';
import { SourcesField } from '@/app/pages/reports/builder/components/fields/sources-field';
import { useBlockMetrics } from '@/app/pages/reports/builder/hooks/use-block-metrics';
import { CHART_TYPE_LABELS } from '@/app/pages/reports/shared/lib/labels';
import type { ReportBlock, ReportMetricItem } from '@/app/pages/reports/shared/types';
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
import { isOneOf } from '@/app/shared/utils/is-one-of';

type BlockOf<T extends ReportBlock['type']> = Extract<ReportBlock, { type: T }>;

type FieldsProps<T extends ReportBlock['type']> = {
  block: BlockOf<T>;
  onChange: (block: BlockOf<T>) => void;
};

const MAX_ITEMS = 4;

function TitleField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string | null | undefined;
  onChange: (title: string | null) => void;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>Title (optional)</FieldLabel>
      <Input
        id={id}
        value={value ?? ''}
        maxLength={120}
        onChange={(event) => onChange(event.target.value || null)}
      />
    </Field>
  );
}

function AggregationSelect<T extends readonly ReportMetricItem['aggregation'][]>({
  id,
  options,
  value,
  onChange,
}: {
  id: string;
  options: T;
  value: T[number];
  onChange: (value: T[number]) => void;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>Calculation</FieldLabel>
      <Select value={value} onValueChange={(next) => isOneOf(options, next) && onChange(next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {AGGREGATION_LABELS[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** KPI cards and table columns: each item is one parameter with one calculation. */
function MetricItemsField({
  idPrefix,
  noun,
  items,
  onChange,
  sources,
  showCompare,
}: {
  idPrefix: string;
  noun: string;
  items: ReportMetricItem[];
  onChange: (items: ReportMetricItem[]) => void;
  sources: BlockOf<'kpi'>['sources'];
  showCompare: boolean;
}) {
  const { data: metrics = [], isLoading } = useBlockMetrics(sources);

  const update = (index: number, item: ReportMetricItem) =>
    onChange(items.map((current, position) => (position === index ? item : current)));

  const add = () => {
    const metric = metrics[0];

    if (!metric) {
      return;
    }
    onChange([
      ...items,
      { label: null, metric_key: metric.key, aggregation: 'avg', decimals: null, compare_previous: true },
    ]);
  };

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 text-sm font-medium">{noun === 'card' ? 'Cards' : 'Columns'}</legend>
      {items.map((item, index) => {
        const id = `${idPrefix}-${index}`;

        return (
          <div key={id} className="bg-muted/40 flex flex-col gap-4 rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground text-xs font-semibold uppercase">
                {noun === 'card' ? 'Card' : 'Column'} {index + 1}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${noun} ${index + 1}`}
                onClick={() => onChange(items.filter((_, position) => position !== index))}
              >
                <TrashIcon />
              </Button>
            </div>
            <MetricSelect
              id={`${id}-metric`}
              value={item.metric_key}
              metrics={metrics}
              isLoading={isLoading}
              onChange={(metric) => update(index, { ...item, metric_key: metric.key })}
            />
            <AggregationSelect
              id={`${id}-aggregation`}
              options={summaryAggregations}
              value={item.aggregation}
              onChange={(aggregation) => update(index, { ...item, aggregation })}
            />
            <Field>
              <FieldLabel htmlFor={`${id}-label`}>Label (optional)</FieldLabel>
              <Input
                id={`${id}-label`}
                value={item.label ?? ''}
                maxLength={60}
                placeholder="Uses the parameter name"
                onChange={(event) => update(index, { ...item, label: event.target.value || null })}
              />
            </Field>
            {showCompare && item.aggregation !== 'latest' && (
              <CheckboxField
                id={`${id}-compare`}
                checked={item.compare_previous}
                onCheckedChange={(checked) => update(index, { ...item, compare_previous: checked })}
              >
                Compare with the previous period
              </CheckboxField>
            )}
          </div>
        );
      })}
      {items.length < MAX_ITEMS && (
        <Button type="button" variant="outline" size="sm" onClick={add} disabled={metrics.length === 0}>
          <PlusIcon /> Add {noun}
        </Button>
      )}
    </fieldset>
  );
}

export function KpiFields({ block, onChange }: FieldsProps<'kpi'>) {
  return (
    <>
      <TitleField id="kpi-title" value={block.title} onChange={(title) => onChange({ ...block, title })} />
      <SourcesField
        id="kpi-sources"
        sources={block.sources}
        onChange={(sources) => onChange({ ...block, sources })}
      />
      <MetricItemsField
        idPrefix="kpi-item"
        noun="card"
        items={block.items}
        sources={block.sources}
        showCompare
        onChange={(items) => onChange({ ...block, items })}
      />
    </>
  );
}

export function TableFields({ block, onChange }: FieldsProps<'table'>) {
  return (
    <>
      <TitleField id="table-title" value={block.title} onChange={(title) => onChange({ ...block, title })} />
      <SourcesField
        id="table-sources"
        sources={block.sources}
        onChange={(sources) => onChange({ ...block, sources })}
      />
      <MetricItemsField
        idPrefix="table-item"
        noun="column"
        items={block.items}
        sources={block.sources}
        showCompare={false}
        onChange={(items) => onChange({ ...block, items })}
      />
    </>
  );
}

export function ChartFields({ block, onChange }: FieldsProps<'chart'>) {
  const { data: metrics = [], isLoading } = useBlockMetrics(block.sources);

  const deviceCount = metrics.find((metric) => metric.key === block.metric_key)?.device_count ?? 0;

  return (
    <>
      <TitleField id="chart-title" value={block.title} onChange={(title) => onChange({ ...block, title })} />
      <Field>
        <FieldLabel htmlFor="chart-type">Chart</FieldLabel>
        <Select
          value={block.chart_type}
          onValueChange={(value) =>
            isOneOf(reportChartTypes, value) && onChange({ ...block, chart_type: value })
          }
        >
          <SelectTrigger id="chart-type" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {reportChartTypes.map((type) => (
              <SelectItem key={type} value={type}>
                {CHART_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <SourcesField
        id="chart-sources"
        sources={block.sources}
        onChange={(sources) => onChange({ ...block, sources })}
      />
      <MetricSelect
        id="chart-metric"
        value={block.metric_key}
        metrics={metrics}
        isLoading={isLoading}
        numericOnly
        onChange={(metric) => onChange({ ...block, metric_key: metric.key })}
      />
      <div className="flex flex-col gap-4">
        <AggregationSelect
          id="chart-aggregation"
          options={chartAggregations}
          value={block.aggregation}
          onChange={(aggregation) => onChange({ ...block, aggregation })}
        />
        <Field>
          <FieldLabel htmlFor="chart-bucket">Group by time</FieldLabel>
          <Select
            value={block.bucket_size}
            onValueChange={(value) =>
              isOneOf(bucketSizes, value) && onChange({ ...block, bucket_size: value })
            }
          >
            <SelectTrigger id="chart-bucket" className="w-full">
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
        </Field>
      </div>
      <Field>
        <FieldLabel htmlFor="chart-color">Colour</FieldLabel>
        <ColorPicker
          id="chart-color"
          value={block.color ?? '#0f8a8f'}
          onChange={(color) => onChange({ ...block, color })}
        />
      </Field>
      {deviceCount > 1 && (
        <CheckboxField
          id="chart-split"
          checked={block.split_by_device}
          onCheckedChange={(checked) => onChange({ ...block, split_by_device: checked })}
        >
          One line for each device
        </CheckboxField>
      )}
      <CheckboxField
        id="chart-table"
        checked={block.show_data_table}
        onCheckedChange={(checked) => onChange({ ...block, show_data_table: checked })}
      >
        Add a table with lowest, average and highest values
      </CheckboxField>
    </>
  );
}

export function DeviceStatusFields({ block, onChange }: FieldsProps<'device_status'>) {
  return (
    <>
      <TitleField id="status-title" value={block.title} onChange={(title) => onChange({ ...block, title })} />
      <SourcesField
        id="status-sources"
        sources={block.sources}
        onChange={(sources) => onChange({ ...block, sources })}
      />
      <CheckboxField
        id="status-devices"
        checked={block.show_devices}
        onCheckedChange={(checked) => onChange({ ...block, show_devices: checked })}
      >
        List devices that are offline or never connected
      </CheckboxField>
    </>
  );
}
