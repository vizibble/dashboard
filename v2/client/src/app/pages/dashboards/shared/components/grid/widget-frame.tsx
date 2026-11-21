import type { CSSProperties, ReactNode } from 'react';

import { cn } from '@/app/shared/utils/cn';

type WidgetFrameProps = {
  title: string;
  /** Unit shown beside the title. */
  unit?: string | null;
  /** Before the title, e.g. the drag grip. */
  leading?: ReactNode;
  /** After the title, e.g. notes and the menu. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Classes for the title row, e.g. to make it the drag handle. */
  headerClassName?: string;
  style?: CSSProperties;
};

/** The look of a widget: title row and body. Shared by the dashboard grid and the editor preview. */
export function WidgetFrame({
  title,
  unit,
  leading,
  actions,
  children,
  className,
  headerClassName,
  style,
}: WidgetFrameProps) {
  return (
    <section
      aria-label={title}
      style={style}
      className={cn(
        'group/widget bg-card flex h-full min-h-0 flex-col overflow-hidden rounded-lg border',
        className,
      )}
    >
      <header
        className={cn('flex min-h-10 items-center justify-between gap-2 pt-2 pr-2 pl-4', headerClassName)}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {leading}
          <h3 className="truncate text-sm font-medium">{title}</h3>
          {unit && <span className="text-muted-foreground shrink-0 text-xs">{unit}</span>}
        </div>
        {actions && <div className="flex shrink-0 items-center">{actions}</div>}
      </header>
      <div className="numeric min-h-0 flex-1 px-4 pt-1 pb-3">{children}</div>
    </section>
  );
}
