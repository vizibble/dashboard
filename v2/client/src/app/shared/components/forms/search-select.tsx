import { CaretUpDownIcon, CheckIcon, PlusIcon, XIcon } from '@phosphor-icons/react';
import { type Ref, useState } from 'react';

import { Button } from '@/app/shared/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/app/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';
import { cn } from '@/app/shared/utils/cn';

export type SearchSelectOption = { id: string; label: string };

export type SearchSelectProps = {
  id: string;
  value: string;
  options: SearchSelectOption[];
  onChange: (id: string) => void;
  placeholder: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  ref?: Ref<HTMLButtonElement>;
  /** Names the last row, which adds what is missing. Gets the typed text, '' when none; undefined hides it. */
  addLabel?: (typed: string) => string | undefined;
  /** Runs when that row is chosen. The list closes. */
  onAdd?: (typed: string) => void;
};

/** Picks one of `options` by searching, or adds a missing one. */
export function SearchSelect({
  id,
  value,
  options,
  onChange,
  placeholder,
  searchPlaceholder = 'Search',
  emptyText = 'No matches.',
  clearable = false,
  disabled,
  invalid,
  ref,
  addLabel,
  onAdd,
}: SearchSelectProps) {
  const [open, setOpen] = useState(false);

  const [search, setSearch] = useState('');

  const typed = search.trim();

  const exists = options.some(({ label }) => label.toLowerCase() === typed.toLowerCase());

  const add = exists ? undefined : addLabel?.(typed);

  // In the given order, so Enter takes a match before it adds a new one.
  const matches = options.filter(({ label }) => label.toLowerCase().includes(typed.toLowerCase()));

  const selected = options.find((option) => option.id === value);

  const close = () => {
    setOpen(false);
    setSearch('');
  };

  const choose = (next: string) => {
    onChange(next);
    close();
  };

  return (
    <Popover open={open} onOpenChange={(next) => (next ? setOpen(true) : close())} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          ref={ref}
          type="button"
          variant="outline"
          disabled={disabled}
          aria-invalid={invalid || undefined}
          // Takes its width from the form, never from a long name.
          className="w-0 min-w-full justify-between font-normal"
        >
          <span className={cn('min-w-0 truncate', !value && 'text-muted-foreground')}>
            {selected?.label ?? (value || placeholder)}
          </span>
          <CaretUpDownIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
        <Command shouldFilter={false} defaultValue={value}>
          <CommandInput
            placeholder={searchPlaceholder}
            maxLength={160}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList className={add && 'scroll-pb-11'}>
            {matches.length === 0 && !add && <CommandEmpty>{emptyText}</CommandEmpty>}
            {matches.map((option) => (
              <CommandItem key={option.id} value={option.id} onSelect={() => choose(option.id)}>
                <CheckIcon
                  aria-hidden="true"
                  className={cn('shrink-0', option.id !== value && 'opacity-0')}
                />
                <span className="min-w-0 flex-1 wrap-break-word">{option.label}</span>
              </CommandItem>
            ))}
            {clearable && value && !typed && (
              <CommandItem value="clear choice" onSelect={() => choose('')}>
                <XIcon aria-hidden="true" /> Clear
              </CommandItem>
            )}
            {add && (
              // Stays in sight below a long list.
              <div className="bg-popover sticky bottom-0 border-t first:border-t-0">
                <CommandItem
                  value={`add ${typed}`}
                  onSelect={() => {
                    close();
                    onAdd?.(typed);
                  }}
                >
                  <PlusIcon aria-hidden="true" />
                  <span className="min-w-0 flex-1 wrap-break-word">{add}</span>
                </CommandItem>
              </div>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
