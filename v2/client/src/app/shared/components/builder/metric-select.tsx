import type { DiscoveredMetric } from '@vizibble/shared/analytics';

import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

const isNumeric = (metric: DiscoveredMetric) =>
  metric.data_type === 'number' || metric.data_type === 'integer';

type MetricSelectProps = {
  id: string;
  label?: string;
  value: string;
  onChange: (metric: DiscoveredMetric) => void;
  metrics: DiscoveredMetric[];
  isLoading: boolean;
  /** Charts can only plot numbers. */
  numericOnly?: boolean;
  error?: string;
};

export function MetricSelect({
  id,
  label = 'Reading',
  value,
  onChange,
  metrics,
  isLoading,
  numericOnly = false,
  error,
}: MetricSelectProps) {
  const options = numericOnly ? metrics.filter(isNumeric) : metrics;

  const placeholder = isLoading ? 'Loading readings…' : 'Choose a reading';

  return (
    <Field>
      <FieldLabel htmlFor={id} required>
        {label}
      </FieldLabel>
      <Select
        value={value}
        onValueChange={(key) => {
          const metric = options.find((option) => option.key === key);

          if (metric) {
            onChange(metric);
          }
        }}
      >
        <SelectTrigger id={id} className="w-full" aria-invalid={Boolean(error) || undefined}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((metric) => (
            <SelectItem key={metric.key} value={metric.key}>
              {metric.label}
              {metric.symbol || metric.unit ? ` (${metric.symbol ?? metric.unit})` : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError>{error}</FieldError>
    </Field>
  );
}
