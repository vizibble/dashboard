import {
  alertCalculations,
  alertFrequencies,
  alertOperators,
  alertSeverities,
  MAX_ALERT_RECIPIENTS,
} from '@vizibble/shared/alerts';

import { useFetchMembers } from '@/app/pages/(organisation)/members/hooks/use-member-queries';
import { EmailChipsField } from '@/app/pages/alerts/builder/components/fields/email-chips-field';
import { MetricSelect } from '@/app/pages/alerts/builder/components/fields/metric-select';
import { SourcesField } from '@/app/pages/alerts/builder/components/fields/sources-field';
import type { AlertBuilder } from '@/app/pages/alerts/builder/hooks/use-alert-builder';
import { useAlertMetrics } from '@/app/pages/alerts/builder/hooks/use-alert-metrics';
import {
  CALCULATION_LABELS,
  FREQUENCY_LABELS,
  OPERATOR_LABELS,
  SEVERITY_LABELS,
} from '@/app/pages/alerts/shared/lib/labels';
import type { AlertFrequency } from '@/app/pages/alerts/shared/types';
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

type PanelProps = Pick<AlertBuilder, 'draft' | 'patch'>;

/** Choices for a select from a constant list and its labels. */
function OptionSelect<T extends string>({
  id,
  label,
  value,
  options,
  labels,
  onChange,
  required,
}: {
  id: string;
  label: string;
  value: T;
  options: readonly T[];
  labels: Record<T, string>;
  onChange: (value: T) => void;
  required?: boolean;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <Select value={value} onValueChange={(next) => isOneOf(options, next) && onChange(next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {labels[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function DetailsPanel({ draft, patch, suggestedName }: PanelProps & { suggestedName: string }) {
  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="alert-name">Alert name</FieldLabel>
        <Input
          id="alert-name"
          value={draft.name}
          maxLength={160}
          placeholder={suggestedName || 'Oven too hot'}
          onChange={(event) => patch({ name: event.target.value })}
        />
      </Field>
      <OptionSelect
        id="alert-severity"
        label="Severity"
        value={draft.severity}
        options={alertSeverities}
        labels={SEVERITY_LABELS}
        onChange={(severity) => patch({ severity })}
      />
    </div>
  );
}

export function ConditionPanel({
  draft,
  patch,
  setFrequency,
}: PanelProps & { setFrequency: (frequency: AlertFrequency) => void }) {
  const { data: metrics = [], isLoading } = useAlertMetrics(draft.sources);

  const metric = metrics.find((candidate) => candidate.key === draft.metric_key);

  const unit = metric?.symbol ?? metric?.unit;

  return (
    <div className="flex flex-col gap-4">
      <SourcesField id="alert-sources" sources={draft.sources} onChange={(sources) => patch({ sources })} />
      <MetricSelect
        id="alert-metric"
        value={draft.metric_key}
        metrics={metrics}
        isLoading={isLoading}
        numericOnly
        onChange={(chosen) => patch({ metric_key: chosen.key })}
      />
      <OptionSelect
        id="alert-operator"
        label="Is"
        value={draft.operator}
        options={alertOperators}
        labels={OPERATOR_LABELS}
        onChange={(operator) => patch({ operator })}
      />
      <Field>
        <FieldLabel htmlFor="alert-threshold" required>
          {unit ? `Limit (${unit})` : 'Limit'}
        </FieldLabel>
        <Input
          id="alert-threshold"
          type="number"
          inputMode="decimal"
          step="any"
          placeholder="80"
          value={draft.threshold}
          onChange={(event) => patch({ threshold: event.target.value })}
          aria-invalid={draft.threshold.trim() === '' || undefined}
        />
      </Field>
      <OptionSelect
        id="alert-frequency"
        label="Check"
        value={draft.frequency}
        options={alertFrequencies}
        labels={FREQUENCY_LABELS}
        onChange={setFrequency}
      />
      {draft.frequency !== 'instant' && (
        <OptionSelect
          id="alert-calculation"
          label="Using"
          value={draft.calculation}
          options={alertCalculations.filter((calculation) => calculation !== 'latest')}
          labels={CALCULATION_LABELS}
          onChange={(calculation) => patch({ calculation })}
        />
      )}
    </div>
  );
}

const SUGGESTIONS_ID = 'alert-recipient-suggestions';

export function RecipientsPanel({ draft, patch }: PanelProps) {
  const { data: members = [] } = useFetchMembers();

  const suggestions = members.filter((member) => !draft.recipients.includes(member.user.email.toLowerCase()));

  return (
    <div className="flex flex-col gap-4">
      {/* Teammates are the usual recipients, so their addresses autocomplete. */}
      <datalist id={SUGGESTIONS_ID}>
        {suggestions.map((member) => (
          <option key={member.user.email} value={member.user.email} label={member.user.name} />
        ))}
      </datalist>
      <EmailChipsField
        id="alert-recipients"
        label="Send to"
        required
        value={draft.recipients}
        max={MAX_ALERT_RECIPIENTS}
        suggestionsId={SUGGESTIONS_ID}
        onChange={(recipients) => patch({ recipients })}
      />
      <p className="text-muted-foreground text-sm">
        {draft.recipients.length} of {MAX_ALERT_RECIPIENTS} recipients
      </p>
    </div>
  );
}
