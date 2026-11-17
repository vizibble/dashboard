import type { ReactNode } from 'react';

import { Checkbox } from '@/app/shared/components/ui/checkbox';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { cn } from '@/app/shared/utils/cn';

type CheckboxFieldProps = {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
};

export function CheckboxField({
  id,
  checked,
  onCheckedChange,
  children,
  className,
  disabled,
}: CheckboxFieldProps) {
  return (
    <Field orientation="horizontal" className={cn('items-center gap-2', className)}>
      <Checkbox id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
      <FieldLabel htmlFor={id} className="min-w-0 cursor-pointer truncate font-normal">
        {children}
      </FieldLabel>
    </Field>
  );
}

type NumberFieldProps = {
  id: string;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
};

/** Optional number; leave it empty to use the widget default. */
export function NumberField({ id, label, value, onChange }: NumberFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        placeholder="Optional"
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
      />
    </Field>
  );
}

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
};

/** Local date-time input that stores an ISO instant. */
export function DateTimeField({ id, label, value, onChange }: DateTimeFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type="datetime-local"
        value={toLocalInputValue(value)}
        onChange={(event) => onChange(event.target.value ? new Date(event.target.value).toISOString() : null)}
      />
    </Field>
  );
}
