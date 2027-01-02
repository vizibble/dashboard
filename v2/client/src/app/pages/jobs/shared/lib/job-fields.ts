import { type ContextKey, oeeContextKeys, type TemplateKey } from '@vizibble/shared/context';
import type { PickList } from '@vizibble/shared/lists';

/** Rejects are recorded as dated entries, never typed as a job detail. */
export const isEntered = (field: { key: string }) => field.key !== oeeContextKeys.rejected;

/** A template that has "rejected" offers rejection entry. */
export const takesRejects = (fields: { key: string }[]) => fields.some((field) => !isEntered(field));

type Filled = Pick<ContextKey, 'id' | 'filled_by'>;

/** Set by choosing another of these fields, so nobody types it. */
export const isFilled = (field: Filled, fields: Filled[]) =>
  fields.some((source) => source.id === field.filled_by);

/** What stops a form from being saved, by the key of the field where it is fixed. */
export function keyErrors(keys: TemplateKey[], lists: PickList[], valueOf: (key: string) => string) {
  const sourceOf = (key: TemplateKey) => keys.find((source) => source.id === key.filled_by);

  /** What the key will have once saved: typed, or set by the entry chosen in its source. */
  const resolved = (key: TemplateKey): string => {
    const source = sourceOf(key);

    if (!source) {
      return valueOf(key.key).trim();
    }
    const option = lists
      .find((list) => list.key === source.key)
      ?.options.find(({ name }) => name === resolved(source));

    return String(option?.values.find((value) => value.key === key.key)?.value ?? '');
  };

  const errors: Record<string, string> = {};

  for (const key of keys.filter((item) => item.required && resolved(item) === '')) {
    let field = key;

    for (let source = sourceOf(field); source; source = sourceOf(field)) {
      field = source;
    }
    errors[field.key] ??=
      field === key || resolved(field) === ''
        ? `${field.uses_list ? 'Choose' : 'Enter'} ${field.label.toLowerCase()}.`
        : `${key.label} is not set for this ${field.label.toLowerCase()}. Add it in Shifts and lists.`;
  }

  return errors;
}
