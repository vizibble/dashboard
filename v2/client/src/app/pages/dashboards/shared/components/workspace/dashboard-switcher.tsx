import { CaretUpDownIcon, CheckIcon, LockSimpleIcon, PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import { useDashboardWorkspace } from '@/app/pages/dashboards/shared/hooks/use-dashboard-workspace';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/app/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';
import { cn } from '@/app/shared/utils/cn';

/** Search appears once the list is long enough that scanning it is slower than typing. */
const SEARCH_FROM = 7;

/**
 * The dashboard name as a context switcher: a searchable list of dashboards with
 * "New dashboard" at the end. Plain text while editing or when there is nothing to switch to.
 */
export function DashboardSwitcher({ name }: { name: string }) {
  const { dashboards, selectedId, select, canCreate, dialogs, layout } = useDashboardWorkspace();

  const [open, setOpen] = useState(false);

  if (layout.editing || (dashboards.length < 2 && !canCreate)) {
    return name;
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${name}, switch dashboard`}
          className="hover:bg-muted focus-visible:ring-ring/50 data-[state=open]:bg-muted inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px]"
        >
          <span className="min-w-0 truncate">{name}</span>
          <CaretUpDownIcon size={16} aria-hidden="true" className="text-muted-foreground shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto max-w-[min(28rem,calc(100vw-2rem))] min-w-64 p-0">
        <Command>
          {dashboards.length >= SEARCH_FROM && <CommandInput placeholder="Find dashboard…" />}
          <CommandList className="max-h-72">
            <CommandEmpty>No matches.</CommandEmpty>
            <CommandGroup heading="Dashboards">
              {dashboards.map((item) => (
                <CommandItem
                  key={item.id}
                  value={`${item.name} ${item.id}`}
                  onSelect={() => {
                    select(item.id);
                    setOpen(false);
                  }}
                >
                  <CheckIcon
                    aria-hidden="true"
                    className={cn('shrink-0', item.id !== selectedId && 'opacity-0')}
                  />
                  <span className="min-w-0 flex-1 wrap-break-word">{item.name}</span>
                  {item.visibility === 'private' && (
                    <LockSimpleIcon aria-label="Private" className="text-muted-foreground shrink-0" />
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
            {canCreate && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    value="new dashboard"
                    onSelect={() => {
                      setOpen(false);
                      dialogs.createDashboard();
                    }}
                  >
                    <PlusIcon aria-hidden="true" />
                    New dashboard
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
