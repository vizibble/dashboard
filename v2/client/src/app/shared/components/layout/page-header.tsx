import { ArrowLeftIcon, DotsThreeIcon, type Icon } from '@phosphor-icons/react';
import { Fragment, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '@/app/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/shared/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';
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
 * Sticky page head: title + status on the left, actions on the right.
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
    <header
      className={cn(
        'bg-background/95 sticky top-0 z-20 -mx-4 border-b px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 sm:py-4 lg:-mx-8 lg:px-8 [@media(max-height:32rem)]:static',
        className,
      )}
    >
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
      <div className="flex items-start justify-between gap-3 sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="text-foreground max-w-full min-w-0 truncate text-xl leading-tight font-semibold tracking-tight sm:text-2xl">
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
          <>
            <div className="hidden shrink-0 items-center gap-2 sm:flex">
              {actions}
              {menu && menu.length > 0 && <PageMenu items={menu} />}
            </div>
            <MobileActions actions={actions} menu={menu} />
          </>
        )}
      </div>
    </header>
  );
}

/**
 * On phones every action collapses behind one menu button, so the title and description get the
 * full width. Choosing an action closes the menu; controls that open their own popup keep it open.
 */
function MobileActions({ actions, menu }: Pick<PageHeaderProps, 'actions' | 'menu'>) {
  const [open, setOpen] = useState(false);

  const closeOnAction = (event: MouseEvent<HTMLDivElement>) => {
    const control = event.target instanceof Element ? event.target.closest('button, a') : null;

    if (control && !control.hasAttribute('aria-haspopup') && control.getAttribute('role') !== 'combobox') {
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon-sm" aria-label="Page actions" className="shrink-0 sm:hidden">
          <DotsThreeIcon weight="bold" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-auto max-w-[calc(100vw-2rem)] min-w-40 p-1.5"
        onClickCapture={closeOnAction}
      >
        {actions && (
          <div className="[&>a]:text-foreground [&>button:not([role=combobox])]:text-foreground [&>a]:hover:bg-accent [&>button:not([role=combobox])]:hover:bg-accent [&>a]:hover:text-accent-foreground [&>button:not([role=combobox])]:hover:text-accent-foreground flex flex-col gap-0.5 [&>*]:w-full [&>a]:h-8 [&>a]:w-full [&>a]:justify-start [&>a]:gap-2 [&>a]:rounded-sm [&>a]:border-0 [&>a]:bg-transparent [&>a]:px-2 [&>a]:text-sm [&>a]:font-normal [&>a]:shadow-none [&>button:not([role=combobox])]:h-8 [&>button:not([role=combobox])]:w-full [&>button:not([role=combobox])]:justify-start [&>button:not([role=combobox])]:gap-2 [&>button:not([role=combobox])]:rounded-sm [&>button:not([role=combobox])]:border-0 [&>button:not([role=combobox])]:bg-transparent [&>button:not([role=combobox])]:px-2 [&>button:not([role=combobox])]:text-sm [&>button:not([role=combobox])]:font-normal [&>button:not([role=combobox])]:shadow-none">
            {actions}
          </div>
        )}
        {menu && menu.length > 0 && (
          <>
            {actions && <div className="bg-border -mx-1.5 my-1.5 h-px" />}
            <div className="flex flex-col">
              {menu.map((item) => (
                <Button
                  key={item.label}
                  variant="ghost"
                  size="sm"
                  disabled={item.disabled}
                  onClick={item.onSelect}
                  className={cn(
                    'h-8 justify-start px-2 font-normal',
                    item.destructive && 'text-destructive hover:text-destructive',
                  )}
                >
                  {item.icon && <item.icon aria-hidden="true" />}
                  {item.label}
                </Button>
              ))}
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function PageMenu({ items }: { items: PageMenuItem[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon-sm" aria-label="More actions">
          <DotsThreeIcon weight="bold" aria-hidden="true" />
        </Button>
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
