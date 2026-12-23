import type { ComponentProps } from 'react';

import { KeyFields } from '@/app/pages/job-cards/components/key-fields';
import { FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { Label } from '@/app/shared/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

/** One reject entry: how many, and what the template asks about them. */
export function RejectFields({
  quantityRequired,
  quantityError,
  operators,
  operator,
  onOperator,
  quantity,
  fields,
  onQuantity,
}: {
  /** Ending a job may have no rejects; the Add rejects form needs a number. */
  quantityRequired?: boolean;
  quantityError?: string | null;
  /** Everyone who worked on the job; asked only when there were several. */
  operators: string[];
  operator: string;
  onOperator: (value: string) => void;
  quantity: string;
  fields: Omit<ComponentProps<typeof KeyFields>, 'idPrefix'>;
  onQuantity: (value: string) => void;
}) {
  return (
    <>
      <div className="grid gap-2">
        <FieldLabel htmlFor="reject-pieces" required={quantityRequired}>
          Rejected pieces
        </FieldLabel>
        <Input
          id="reject-pieces"
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          value={quantity}
          aria-invalid={Boolean(quantityError)}
          onChange={(event) => onQuantity(event.target.value)}
        />
        <FieldError>{quantityError}</FieldError>
      </div>
      <KeyFields idPrefix="reject" {...fields} />
      {operators.length > 1 && (
        <div className="grid gap-2">
          <Label htmlFor="reject-made-by">Who made these?</Label>
          <Select value={operator} onValueChange={onOperator}>
            <SelectTrigger id="reject-made-by" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {operators.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </>
  );
}
