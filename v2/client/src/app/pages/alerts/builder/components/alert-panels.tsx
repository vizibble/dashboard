import {
  alertCalculations,
  alertFrequencies,
  alertLimitOperators,
  deviceStateMetric,
  MAX_ALERT_RECIPIENTS,
} from '@vizibble/shared/alerts';

import { SourcesField } from '@/app/pages/alerts/builder/components/sources-field';
import type { AlertBuilder } from '@/app/pages/alerts/builder/hooks/use-alert-builder';
import { useAlertMetrics } from '@/app/pages/alerts/builder/hooks/use-alert-metrics';
import { CALCULATION_LABELS, FREQUENCY_LABELS, OPERATOR_LABELS } from '@/app/pages/alerts/shared/lib/labels';
import type { AlertFrequency } from '@/app/pages/alerts/shared/types';
import { useFetchMembers } from '@/app/pages/settings/organisation/hooks/use-member-queries';
import { ActiveSwitch } from '@/app/shared/components/builder/active-switch';
import { EmailChipsField } from '@/app/shared/components/builder/email-chips-field';
import { MetricSelect } from '@/app/shared/components/builder/metric-select';
import { SegmentedControl } from '@/app/shared/components/builder/segmented-control';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';

type PanelProps = Pick<AlertBuilder, 'draft' | 'patch'>;

/** A few exclusive choices from a constant list and its labels. */
function OptionRadios<T extends string>({
  id,
  label,
  value,
  options,
  labels,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  options: readonly T[];
  labels: Record<T, string>;
  onChange: (value: T) => void;
}) {
  return (
    <Field>
      <FieldLabel id={id}>{label}</FieldLabel>
      <SegmentedControl labelledBy={id} value={value} options={options} labels={labels} onChange={onChange} />
    </Field>
  );
}

export function ConditionPanel({
  draft,
  patch,
  setFrequency,
  suggestedName,
  errorOf,
}: PanelProps & {
  setFrequency: (frequency: AlertFrequency) => void;
  suggestedName: string;
  errorOf: AlertBuilder['errorOf'];
}) {
  const { data: metrics, isDetail, isLoading } = useAlertMetrics(draft.sources);

  const metric = metrics.find((candidate) => candidate.key === draft.metric_key);

  const unit = metric?.symbol ?? metric?.unit;

  const { operator } = draft;

  return (
    <div className="flex flex-col gap-4">
      <SourcesField id="alert-sources" sources={draft.sources} onChange={(sources) => patch({ sources })} />
      <MetricSelect
        id="alert-metric"
        value={draft.metric_key}
        metrics={metrics}
        isLoading={isLoading}
        label="Watch"
        error={errorOf('metric_key')}
        onChange={(chosen) => {
          const detail = isDetail(chosen.key);

          const limitOperator = operator === 'changed' ? 'above' : operator;

          patch({ metric_key: chosen.key, operator: detail ? 'changed' : limitOperator });
          // Device state is always the value right now, and a change is told at once.
          if (detail || deviceStateMetric(chosen.key)) {
            setFrequency('instant');
          }
        }}
      />
      {operator === 'changed' ? (
        <p className="text-sm">Alerts each time it changes.</p>
      ) : (
        <>
          <OptionRadios
            id="alert-operator"
            label="Alert when"
            value={operator}
            options={alertLimitOperators}
            labels={OPERATOR_LABELS}
            onChange={(chosen) => patch({ operator: chosen })}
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
              aria-invalid={Boolean(errorOf('threshold')) || undefined}
            />
            <FieldError>{errorOf('threshold')}</FieldError>
          </Field>
        </>
      )}
      {operator !== 'changed' && !deviceStateMetric(draft.metric_key) && (
        <OptionRadios
          id="alert-frequency"
          label="How often"
          value={draft.frequency}
          options={alertFrequencies}
          labels={FREQUENCY_LABELS}
          onChange={setFrequency}
        />
      )}
      {draft.frequency !== 'instant' && (
        <OptionRadios
          id="alert-calculation"
          label="Compare"
          value={draft.calculation}
          options={alertCalculations.filter((calculation) => calculation !== 'latest')}
          labels={CALCULATION_LABELS}
          onChange={(calculation) => patch({ calculation })}
        />
      )}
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
      <ActiveSwitch
        enabled={draft.enabled}
        onChange={(enabled) => patch({ enabled })}
        activeText={
          operator === 'changed'
            ? 'Emails when it changes.'
            : 'Checks the reading and emails when the limit is crossed.'
        }
        pausedText="Nothing is checked or sent while paused."
      />
    </div>
  );
}

const SUGGESTIONS_ID = 'alert-recipient-suggestions';

export function RecipientsPanel({
  draft,
  patch,
  errorOf,
}: PanelProps & { errorOf: AlertBuilder['errorOf'] }) {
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
        error={errorOf('recipients')}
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
