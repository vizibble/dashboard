import type { TemplateKey } from '@vizibble/shared/context';

import { PickField } from '@/app/pages/job-cards/components/pick-field';
import { isFilled } from '@/app/pages/job-cards/shared/lib/job-fields';
import { FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';

/** The inputs a template asks for, on a job, a stop or a reject. What another field fills in isn't asked. */
export function KeyFields({
  idPrefix,
  keys,
  valueOf,
  onChange,
  errors,
}: {
  idPrefix: string;
  keys: TemplateKey[];
  valueOf: (key: string) => string;
  onChange: (key: string, value: string) => void;
  /** By key. */
  errors: Record<string, string>;
}) {
  return keys
    .filter((key) => !isFilled(key, keys))
    .map((key) => {
      const id = `${idPrefix}-${key.key}`;

      return (
        <div key={key.id} className="grid gap-2">
          <FieldLabel htmlFor={id} required={key.required}>
            {key.label}
          </FieldLabel>
          {key.uses_list ? (
            <PickField
              id={id}
              label={key.label}
              value={valueOf(key.key)}
              listKey={key.key}
              onChange={(value) => onChange(key.key, value)}
            />
          ) : (
            <Input
              id={id}
              type={key.data_type === 'number' ? 'number' : 'text'}
              inputMode={key.data_type === 'number' ? 'decimal' : 'text'}
              step="any"
              value={valueOf(key.key)}
              aria-invalid={Boolean(errors[key.key]) || undefined}
              onChange={(event) => onChange(key.key, event.target.value)}
            />
          )}
          <FieldError>{errors[key.key]}</FieldError>
        </div>
      );
    });
}
