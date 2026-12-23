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

/** Quantity and reason of one reject entry. */
export function RejectFields({
  quantityRequired,
  quantityError,
  operators,
  operator,
  onOperator,
  quantity,
  reason,
  reasons,
  onQuantity,
  onReason,
}: {
  /** Ending a job may have no rejects; the Add rejects form needs a number. */
  quantityRequired?: boolean;
  quantityError?: string | null;
  /** Everyone who worked on the job; asked only when there were several. */
  operators: string[];
  operator: string;
  onOperator: (value: string) => void;
  quantity: string;
  reason: string;
  /** Reasons used before, offered while typing. */
  reasons: string[];
  onQuantity: (value: string) => void;
  onReason: (value: string) => void;
}) {
  return (
    <>
      <div className="grid gap-2">
        <FieldLabel htmlFor="reject-quantity" required={quantityRequired}>
          Rejected pieces
        </FieldLabel>
        <Input
          id="reject-quantity"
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
      <div className="grid gap-2">
        <Label htmlFor="reject-reason">Reason</Label>
        <Input
          id="reject-reason"
          list="reject-reasons"
          maxLength={120}
          value={reason}
          onChange={(event) => onReason(event.target.value)}
        />
        <datalist id="reject-reasons">
          {reasons.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      </div>
      {operators.length > 1 && (
        <div className="grid gap-2">
          <Label htmlFor="reject-operator">Who made these?</Label>
          <Select value={operator} onValueChange={onOperator}>
            <SelectTrigger id="reject-operator" className="w-full">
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
