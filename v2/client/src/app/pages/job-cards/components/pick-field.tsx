import { CaretUpDownIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '@/app/shared/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/app/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';

/** Picks a name from a searchable list. */
export function PickField({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" className="w-full justify-between font-normal">
          <span className={value ? undefined : 'text-muted-foreground'}>
            {value || `Choose ${label.toLowerCase()}`}
          </span>
          <CaretUpDownIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
        <Command>
          <CommandInput placeholder="Search" />
          <CommandList>
            <CommandEmpty>
              Not in the list. Add it in{' '}
              <Link to="/production-setup" className="text-primary underline underline-offset-4">
                Production setup
              </Link>
              .
            </CommandEmpty>
            {value && <CommandItem onSelect={() => choose('')}>Clear</CommandItem>}
            {options.map((option) => (
              <CommandItem key={option} value={option} onSelect={() => choose(option)}>
                {option}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
