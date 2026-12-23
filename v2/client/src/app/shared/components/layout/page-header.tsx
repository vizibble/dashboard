import { ArrowLeftIcon, DotsThreeIcon, type Icon } from '@phosphor-icons/react';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '@/app/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/shared/components/ui/dropdown-menu';
import { cn } from '@/app/shared/utils/cn';

/** An entry in the page header overflow menu. */
export type PageMenuItem = {
  label: string;
  icon?: Icon;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
};

type PageHeaderProps = {
  title: string;
  /** Replaces the plain title text, e.g. with a switcher. `title` still names the page. */
  titleContent?: ReactNode;
  description?: string;
  /** Status indicator shown next to the title, e.g. <Indicator tone="green">Online</Indicator>. */
  status?: ReactNode;
  /** Link back to the parent page (list or parent record). */
  back?: { to: string; label: string };
  /** Buttons on the right. Put the primary action last. */
  actions?: ReactNode;
  /** Secondary actions collected in a "…" menu. */
  menu?: PageMenuItem[];
  className?: string;
};

/**
 * Page head: title + status on the left, actions on the right. It sits on the page backdrop with
 * no bar or border, so the page reads as one continuous surface.
 * Must be the first child of <PageContainer>.
 */
export function PageHeader({
  title,
  titleContent,
  description,
  status,
  back,
  actions,
  menu,
  className,
}: PageHeaderProps) {
  const hasActions = Boolean(actions) || (menu !== undefined && menu.length > 0);

  return (
    <header className={cn('pt-2 pb-1 sm:pt-4', className)}>
      {back && (
        <Link
          to={back.to}
          className="group text-muted-foreground hover:text-foreground focus-visible:ring-ring mb-1 inline-flex max-w-full items-center gap-1 rounded-sm text-xs font-medium transition-colors duration-(--motion-fast) focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeftIcon
            size={12}
            weight="bold"
            aria-hidden="true"
            className="ease-enter transition-transform duration-(--motion-fast) group-hover:-translate-x-0.5"
          />
          <span className="truncate">{back.label}</span>
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="text-foreground max-w-full min-w-0 truncate text-2xl leading-tight font-medium tracking-tight sm:text-3xl">
              {titleContent ?? title}
            </h1>
            {status}
          </div>
          {description && (
            <p className="text-muted-foreground mt-1 line-clamp-2 text-sm text-pretty lg:line-clamp-1">
              {description}
            </p>
          )}
        </div>
        {hasActions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
            {menu && menu.length > 0 && <PageMenu items={menu} />}
          </div>
        )}
      </div>
    </header>
  );
}

export function PageMenu({ items, label }: { items: PageMenuItem[]; label?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {label ? (
          <Button variant="outline" className="border-border h-14 rounded-lg px-4">
            <DotsThreeIcon weight="bold" aria-hidden="true" /> {label}
          </Button>
        ) : (
          <Button variant="outline" size="icon-sm" aria-label="More actions">
            <DotsThreeIcon weight="bold" aria-hidden="true" />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {items.map((item, index) => (
          <Fragment key={item.label}>
            {item.destructive && index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuItem
              onSelect={item.onSelect}
              disabled={item.disabled}
              variant={item.destructive ? 'destructive' : 'default'}
            >
              {item.icon && <item.icon aria-hidden="true" />}
              {item.label}
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const INDICATOR_TONES = {
  gray: 'bg-muted text-muted-foreground [--dot:var(--color-muted-foreground)]',
  green: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 [--dot:var(--color-emerald-500)]',
  orange: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 [--dot:var(--color-amber-500)]',
  red: 'bg-red-500/10 text-red-700 dark:text-red-400 [--dot:var(--color-red-500)]',
  blue: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 [--dot:var(--color-sky-500)]',
} as const;

/** ERPNext-style status pill: coloured dot + label. */
export function Indicator({
  tone = 'gray',
  children,
}: {
  tone?: keyof typeof INDICATOR_TONES;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
        INDICATOR_TONES[tone],
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-(--dot)" />
      {children}
    </span>
  );
}
