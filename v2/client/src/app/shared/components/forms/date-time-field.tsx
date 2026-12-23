import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';

/** An ISO instant as the value of a `datetime-local` input, in the browser's timezone. */
function toLocalInputValue(value: string | null) {
  if (!value) {
    return '';
  }
  const date = new Date(value);

  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

type DateTimeFieldProps = {
  id: string;
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  required?: boolean;
  /** What is wrong with this time and how to fix it. */
  error?: string | null;
};

/** Local date-time input that stores an ISO instant. */
export function DateTimeField({ id, label, value, onChange, required, error }: DateTimeFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <Input
        id={id}
        type="datetime-local"
        value={toLocalInputValue(value)}
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value ? new Date(event.target.value).toISOString() : null)}
      />
      <FieldError>{error}</FieldError>
    </Field>
  );
}
