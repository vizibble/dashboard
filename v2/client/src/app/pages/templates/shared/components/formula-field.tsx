import type { Parameter } from '@/app/pages/templates/shared/types';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

type FormulaFieldProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Fields that can be used: numbers the device sends, calculated ones and job details. */
  fields: Parameter[];
  disabled?: boolean;
};

/** A formula box with a picker, so nobody has to know or type a field's key. */
export function FormulaField({ id, value, onChange, fields, disabled }: FormulaFieldProps) {
  const options = fields.filter(
    (field) =>
      field.recorded_on === 'device' && (field.data_type === 'number' || field.data_type === 'integer'),
  );

  return (
    <Field>
      <FieldLabel htmlFor={id} required>
        Formula
      </FieldLabel>
      <Input
        id={id}
        value={value}
        placeholder="e.g. temperature * 1.8 + 32"
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
      {options.length > 0 && (
        // Always empty: it only adds to the box above.
        <Select
          value=""
          onValueChange={(key) => onChange(value.trim() ? `${value.trimEnd()} ${key}` : key)}
          disabled={disabled}
        >
          <SelectTrigger className="w-full" aria-label="Insert a field into the formula">
            <SelectValue placeholder="Insert a field" />
          </SelectTrigger>
          <SelectContent>
            {options.map((field) => (
              <SelectItem key={field.key} value={field.key}>
                {field.label} ({field.key})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </Field>
  );
}
