import { BracketsCurlyIcon } from '@phosphor-icons/react';
import { reportVariables } from '@vizibble/shared/reports';
import { useRef, type ComponentProps } from 'react';

import { Button } from '@/app/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/app/shared/components/ui/dropdown-menu';
import { Input } from '@/app/shared/components/ui/input';

type VariableInputProps = Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  id: string;
  value: string;
  onChange: (value: string) => void;
};

/** A text field with an "Insert variable" menu, so nobody has to remember {{period}}. */
export function VariableInput({ id, value, onChange, ...props }: VariableInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const insert = (key: string) => {
    const token = `{{${key}}}`;

    const input = inputRef.current;

    const start = input?.selectionStart ?? value.length;

    const end = input?.selectionEnd ?? value.length;

    const next = value.slice(0, start) + token + value.slice(end);

    onChange(next);
    window.requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <div className="flex gap-2">
      <Input
        ref={inputRef}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 flex-1"
        {...props}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Insert variable"
            title="Insert variable"
          >
            <BracketsCurlyIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="text-muted-foreground text-xs">Insert variable</DropdownMenuLabel>
          {reportVariables.map((variable) => (
            <DropdownMenuItem
              key={variable.key}
              onSelect={() => insert(variable.key)}
              className="flex-col items-start"
            >
              <span className="font-medium">{variable.label}</span>
              <span className="text-muted-foreground text-xs">e.g. {variable.example}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
