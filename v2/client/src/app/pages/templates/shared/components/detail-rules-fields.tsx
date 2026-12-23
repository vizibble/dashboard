import { recordedOn } from '@vizibble/shared/context';

import { type DetailRules, RECORDED_ON_LABELS } from '@/app/pages/templates/shared/lib/parameters';
import type { MetricDataType, Parameter } from '@/app/pages/templates/shared/types';
import { CheckboxField } from '@/app/shared/components/builder/checkbox-field';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

const BY_HAND = 'by-hand';

/** How a detail the team fills in behaves: picked or typed, set by another detail, starting a job. */
export function DetailRulesFields({
  id,
  dataType,
  rules,
  onChange,
  catalogue,
  disabled,
}: {
  /** The detail being edited; it can't fill itself in, and stays on the form it was made for. */
  id?: string;
  dataType: MetricDataType;
  rules: DetailRules;
  onChange: (rules: DetailRules) => void;
  catalogue: Parameter[];
  disabled: boolean;
}) {
  const sources = catalogue.filter(
    (parameter) => parameter.uses_list && parameter.recorded_on === rules.recorded_on && parameter.id !== id,
  );

  return (
    <>
      {!id && (
        <Field>
          <FieldLabel htmlFor="detail-recorded-on">Where is it filled in?</FieldLabel>
          <Select
            value={rules.recorded_on}
            disabled={disabled}
            onValueChange={(next) => {
              const place = recordedOn.find((option) => option === next);

              if (place) {
                onChange({ ...rules, recorded_on: place, filled_by: null, starts_job: false });
              }
            }}
          >
            <SelectTrigger id="detail-recorded-on" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {recordedOn.map((option) => (
                <SelectItem key={option} value={option}>
                  {RECORDED_ON_LABELS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor="detail-filled-by">Filled in</FieldLabel>
        <Select
          value={rules.filled_by ?? BY_HAND}
          disabled={disabled}
          onValueChange={(next) =>
            onChange(
              next === BY_HAND
                ? { ...rules, filled_by: null }
                : { ...rules, filled_by: next, starts_job: false },
            )
          }
        >
          <SelectTrigger id="detail-filled-by" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={BY_HAND}>By hand</SelectItem>
            {sources.map((source) => (
              <SelectItem key={source.id} value={source.id}>
                From {source.label.toLowerCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {dataType === 'string' && (
        <CheckboxField
          id="detail-uses-list"
          checked={rules.uses_list}
          onCheckedChange={(checked) => onChange({ ...rules, uses_list: checked })}
          disabled={disabled}
        >
          Pick from a list
        </CheckboxField>
      )}
      {!rules.filled_by && rules.recorded_on === 'device' && (
        <CheckboxField
          id="detail-starts-job"
          checked={rules.starts_job}
          onCheckedChange={(checked) => onChange({ ...rules, starts_job: checked })}
          disabled={disabled}
        >
          A new value starts a new job
        </CheckboxField>
      )}
    </>
  );
}
