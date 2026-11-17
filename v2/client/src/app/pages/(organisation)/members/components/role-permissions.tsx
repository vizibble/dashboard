import { CheckIcon, MinusIcon, ShieldCheckIcon } from '@phosphor-icons/react';

import {
  ACCESS_COLUMNS,
  getAccessMatrix,
  type AccessCell,
} from '@/app/pages/(organisation)/members/lib/members';
import { roleCan } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { Button } from '@/app/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';

/** Icon button in a member row that opens what their role allows. */
export function RolePermissions({ role, name }: { role: string; name: string }) {
  const rows = getAccessMatrix((permissions) => roleCan(role, permissions));

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Permissions for ${name}`}
          className="text-muted-foreground hover:text-foreground"
        >
          <ShieldCheckIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <table className="text-sm">
          <caption className="sr-only">{`Permissions for ${name}`}</caption>
          <thead className="bg-muted/50">
            <tr>
              <th scope="col" className="text-muted-foreground h-8 px-4 text-left text-xs font-medium">
                Area
              </th>
              {ACCESS_COLUMNS.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  className="text-muted-foreground h-8 w-16 px-2 text-center text-xs font-medium"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.resource} className="border-t">
                <th scope="row" className="px-4 py-1.5 text-left font-medium">
                  {row.label}
                </th>
                {row.cells.map((cell, index) => (
                  <td key={ACCESS_COLUMNS[index]?.id ?? index} className="px-2 py-1.5 text-center">
                    <AccessMark cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </PopoverContent>
    </Popover>
  );
}

function AccessMark({ cell }: { cell: AccessCell }) {
  if (cell === undefined) {
    return <span className="sr-only">Not applicable</span>;
  }
  if (cell) {
    return (
      <>
        <CheckIcon
          aria-hidden="true"
          weight="bold"
          className="inline size-4 text-emerald-600 dark:text-emerald-400"
        />
        <span className="sr-only">Allowed</span>
      </>
    );
  }

  return (
    <>
      <MinusIcon aria-hidden="true" className="text-muted-foreground inline size-4" />
      <span className="sr-only">Not allowed</span>
    </>
  );
}
