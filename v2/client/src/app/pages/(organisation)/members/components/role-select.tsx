import { roleDescriptions, roleLabels, type AssignableRole } from '@vizibble/shared/permissions';

import { isAssignableRole } from '@/app/pages/(organisation)/shared/lib/roles';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

type RoleSelectProps = {
  id?: string;
  value: AssignableRole;
  roles: readonly AssignableRole[];
  onChange: (role: AssignableRole) => void;
  disabled?: boolean;
  'aria-label'?: string;
  className?: string;
};

export function RoleSelect({ id, value, roles, onChange, disabled, className, ...props }: RoleSelectProps) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (isAssignableRole(next)) {
          onChange(next);
        }
      }}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-label={props['aria-label']} className={className}>
        <SelectValue>{roleLabels[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {roles.map((role) => (
          <SelectItem key={role} value={role}>
            <span className="flex flex-col items-start">
              <span>{roleLabels[role]}</span>
              <span className="text-muted-foreground text-xs">{roleDescriptions[role]}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Roles as stacked radio cards, each with its description. */
export function RoleRadioCards({
  value,
  roles,
  onChange,
  disabled,
  name = 'role',
}: Pick<RoleSelectProps, 'value' | 'roles' | 'onChange' | 'disabled'> & { name?: string }) {
  return (
    <div role="radiogroup" aria-label="Role" className="grid gap-2">
      {roles.map((role) => (
        // eslint-disable-next-line jsx-a11y/label-has-associated-control -- the input is nested; text is in child spans
        <label
          key={role}
          className="hover:bg-accent has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-ring flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-focus-visible:ring-2 has-disabled:cursor-not-allowed has-disabled:opacity-50"
        >
          <input
            type="radio"
            name={name}
            value={role}
            checked={value === role}
            disabled={disabled}
            onChange={() => onChange(role)}
            className="accent-primary mt-1 size-4"
          />
          <span className="flex flex-col">
            <span className="text-sm font-medium">{roleLabels[role]}</span>
            <span className="text-muted-foreground text-xs">{roleDescriptions[role]}</span>
          </span>
        </label>
      ))}
    </div>
  );
}
