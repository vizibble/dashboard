import type { DiscoveredMetric } from '@vizibble/shared/analytics';

import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

type MetricSelectProps = {
  id: string;
  label?: string;
  value: string;
  onChange: (metric: DiscoveredMetric) => void;
  metrics: DiscoveredMetric[];
  isLoading: boolean;
  error?: string;
};

export function MetricSelect({
  id,
  label = 'Reading',
  value,
  onChange,
  metrics,
  isLoading,
  error,
}: MetricSelectProps) {
  const placeholder = isLoading ? 'Loading readings…' : 'Choose a reading';

  return (
    <Field>
      <FieldLabel htmlFor={id} required>
        {label}
      </FieldLabel>
      <Select
        value={value}
        onValueChange={(key) => {
          const chosen = metrics.find((metric) => metric.key === key);

          if (chosen) {
            onChange(chosen);
          }
        }}
      >
        <SelectTrigger id={id} className="w-full" aria-invalid={Boolean(error) || undefined}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {metrics.map((metric) => (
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
