import type { ReactNode } from 'react';

type ConnectionRowProps = {
  icon: ReactNode;
  name: string;
  detail?: string;
  action: ReactNode;
};

/** One assistant or phone: what it is on the left, what you can do on the right. */
export function ConnectionRow({ icon, name, detail, action }: ConnectionRowProps) {
  return (
    <li className="flex min-h-15 items-center gap-4 py-2">
      <span className="shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{name}</p>
        {detail && <p className="text-muted-foreground text-xs">{detail}</p>}
      </div>
      {action}
    </li>
  );
}
