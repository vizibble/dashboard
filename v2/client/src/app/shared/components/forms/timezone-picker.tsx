import { CaretUpDownIcon, CheckIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import { Button } from '@/app/shared/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/app/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';
import { cn } from '@/app/shared/utils/cn';
import {
  browserTimezone,
  currentTimeIn,
  findTimezone,
  timezoneOptions,
} from '@/app/shared/utils/time/timezones';

type TimezonePickerProps = {
  id: string;
  value: string;
  onChange: (timezone: string) => void;
  disabled?: boolean;
  'aria-describedby'?: string;
};

export function TimezonePicker({
  id,
  value,
  onChange,
  disabled = false,
  'aria-describedby': describedBy,
}: TimezonePickerProps) {
  const [open, setOpen] = useState(false);

  const [search, setSearch] = useState('');

  const options = timezoneOptions();

  const selected = findTimezone(options, value);

  const deviceName = browserTimezone();

  const device = deviceName ? findTimezone(options, deviceName) : undefined;

  const query = search.trim().toLowerCase();

  const matches = (option: (typeof options)[number]) =>
    [option.name, option.cities, ...option.keywords].some((item) => item.toLowerCase().includes(query));

  const filteredOptions = query ? options.filter(matches) : options;

  const showDevice = device && device.value !== selected?.value;

  const showDeviceInResults = !query || (device !== undefined && matches(device));

  const selectTimezone = (timezone: string) => {
    onChange(timezone);
    setOpen(false);
    setSearch('');
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);

        if (!nextOpen) {
          setSearch('');
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-describedby={describedBy}
          aria-label="Select time zone"
          disabled={disabled}
          className="h-11 w-full justify-between gap-3 px-3 font-normal"
        >
          <span className="min-w-0 flex-1 truncate text-left">
            {selected ? `${selected.name} · ${selected.cities.split(', ')[0]}` : value}
          </span>

          <span className="text-muted-foreground flex shrink-0 items-center gap-2 text-xs tabular-nums">
            {currentTimeIn(value)}
            <CaretUpDownIcon className="size-4 opacity-60" aria-hidden="true" />
          </span>
        </Button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-0 p-0 sm:min-w-80">
        <Command shouldFilter={false} defaultValue={selected?.value}>
          <CommandInput
            placeholder="Search city, country or time zone..."
            value={search}
            onValueChange={setSearch}
          />

          <CommandList className="max-h-80">
            {filteredOptions.length === 0 && <CommandEmpty>No matching time zones found.</CommandEmpty>}

            {showDevice && showDeviceInResults && (
              <CommandGroup heading="Your device">
                <CommandItem value={device.value} onSelect={() => selectTimezone(device.value)}>
                  <CheckIcon
                    className={cn(
                      'size-4 shrink-0',
                      selected?.value === device.value ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{device.name}</span>
                    <span className="text-muted-foreground block truncate text-xs">{device.cities}</span>
                  </span>
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    {currentTimeIn(device.value)}
                  </span>
                </CommandItem>
              </CommandGroup>
            )}

            {filteredOptions.length > 0 && (
              <CommandGroup heading="All time zones">
                {filteredOptions.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={option.value}
                    onSelect={() => selectTimezone(option.value)}
                  >
                    <CheckIcon
                      className={cn(
                        'size-4 shrink-0',
                        selected?.value === option.value ? 'opacity-100' : 'opacity-0',
                      )}
                    />

                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{option.name}</span>
                      <span className="text-muted-foreground block truncate text-xs">{option.cities}</span>
                    </span>

                    <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                      {currentTimeIn(option.value)}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
