import type { ReactNode } from 'react';

import { Checkbox } from '@/app/shared/components/ui/checkbox';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';

type CheckboxFieldProps = {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
};

/** A checkbox with its label, sized like the other fields in this builder. */
export function CheckboxField({ id, checked, onCheckedChange, children, disabled }: CheckboxFieldProps) {
  return (
    <Field orientation="horizontal" className="items-center gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
      <FieldLabel htmlFor={id} className="min-w-0 cursor-pointer font-normal">
        {children}
      </FieldLabel>
    </Field>
  );
}
