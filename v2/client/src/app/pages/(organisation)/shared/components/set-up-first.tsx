import type { Permissions } from '@vizibble/shared/permissions';
import type { ReactNode } from 'react';

import { usePermission } from '@/app/pages/(organisation)/shared/hooks/use-permission';

type SetUpFirstProps = {
  missing: string;
  permission: Permissions;
  /** The link or button that makes what is missing. */
  children: ReactNode;
};

/** Says what is missing before this can be filled in, with the way to make it or who to ask. */
export function SetUpFirst({ missing, permission, children }: SetUpFirstProps) {
  const allowed = usePermission(permission);

  return (
    <p className="text-muted-foreground text-sm">
      {missing && `${missing} `}
      <span className="[&_:is(a,button)]:text-foreground [&_:is(a,button)]:underline [&_:is(a,button)]:underline-offset-4">
        {allowed ? children : 'Ask your manager to set this up.'}
      </span>
    </p>
  );
}
