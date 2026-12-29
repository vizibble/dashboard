import type { Parameter } from '@/app/pages/templates/shared/types';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

type UnitFieldsProps = {
  /** The unit's name so far, so the questions read as a sentence: "1 kg is so many". */
  name: string;
  bases: Parameter[];
  base?: Parameter;
  onBase: (id: string) => void;
  lists: Parameter[];
  list?: Parameter;
  onList: (id: string) => void;
  disabled: boolean;
};

/** What a unit is counted from, and where how many go into one is set. */
export function UnitFields({ name, bases, base, onBase, lists, list, onList, disabled }: UnitFieldsProps) {
  const selects = [
    { id: 'unit-base', label: `1 ${name} is a number of`, options: bases, value: base, set: onBase },
    { id: 'unit-list', label: 'The number is set on each', options: lists, value: list, set: onList },
  ];

  return selects.map(({ id, label, options, value, set }) => (
    <Field key={id}>
      <FieldLabel htmlFor={id} required>
        {label}
      </FieldLabel>
      <Select value={value?.id ?? ''} onValueChange={set} disabled={disabled}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          {options.map((field) => (
            <SelectItem key={field.id} value={field.id}>
              {field.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  ));
}
