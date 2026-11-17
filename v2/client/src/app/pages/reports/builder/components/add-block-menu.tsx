import { PlusIcon } from '@phosphor-icons/react';
import type { ReportBlockType } from '@vizibble/shared/reports';
import { Fragment } from 'react';

import { BLOCK_GROUPS, BLOCK_ICONS } from '@/app/pages/reports/builder/components/block-icons';
import { BLOCK_LABELS } from '@/app/pages/reports/shared/lib/labels';
import { Button } from '@/app/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/shared/components/ui/dropdown-menu';

export function AddBlockMenu({
  onAdd,
  disabled,
}: {
  onAdd: (type: ReportBlockType) => void;
  disabled?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="w-full" disabled={disabled}>
          <PlusIcon /> Add block
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="start"
        avoidCollisions={false}
        collisionPadding={16}
        className="max-h-[min(28rem,var(--radix-dropdown-menu-content-available-height))] w-72 overflow-y-auto"
      >
        {BLOCK_GROUPS.map((group, index) => (
          <Fragment key={group.label}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-muted-foreground text-xs">{group.label}</DropdownMenuLabel>
            {group.types.map((type) => {
              const Icon = BLOCK_ICONS[type];

              return (
                <DropdownMenuItem key={type} onSelect={() => onAdd(type)} className="items-start gap-2.5">
                  <Icon aria-hidden="true" className="mt-0.5" />
                  <span className="flex flex-col">
                    <span className="font-medium">{BLOCK_LABELS[type].label}</span>
                    <span className="text-muted-foreground text-xs">{BLOCK_LABELS[type].description}</span>
                  </span>
                </DropdownMenuItem>
              );
            })}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
