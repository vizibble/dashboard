import { GearIcon, MoonIcon, SunIcon } from '@phosphor-icons/react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { Fragment, useState } from 'react';
import { NavLink, useMatch } from 'react-router-dom';

import { BrandLogo } from '@/app/shared/components/layout/brand-logo';
import { IconSwap } from '@/app/shared/components/ui/icon-swap';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/shared/components/ui/tooltip';
import type { Theme } from '@/app/shared/hooks/use-theme';
import { cn } from '@/app/shared/utils/cn';
import { spring } from '@/app/shared/utils/motion';

const MotionNavLink = motion.create(NavLink);

import { MAIN_NAV_ITEMS, visibleNavItems, visibleSettingsGroups, type Can, type NavItem } from './nav-items';

type NavigationProps = {
  theme: Theme;
  onToggleTheme: () => void;
  can: Can;
};

/**
 * Top bar on every screen size. Tablets and desktops get the main pill nav in the middle; phones
 * keep only the logo here, with the main pills in a floating bar at the bottom (<BottomNavigation>).
 * Settings and the theme switch sit on the right; Settings opens a menu of its pages.
 */
export function TopNavigation({ theme, onToggleTheme, can }: NavigationProps) {
  const mainItems = visibleNavItems(MAIN_NAV_ITEMS, can);

  return (
    <header className="relative z-40 grid h-16 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 pt-[env(safe-area-inset-top)] sm:px-6 lg:px-8">
      <BrandLogo
        to="/dashboard"
        aria-label="Vizibble dashboard"
        className="focus-visible:ring-ring justify-self-start rounded-xl focus-visible:ring-2 focus-visible:outline-none"
      />
      <PillNav items={mainItems} group="main" label="Main navigation" className="max-md:hidden" />
      <div className="col-start-3 flex items-center gap-2 justify-self-end">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} className="max-md:hidden" />
        <SettingsMenu theme={theme} onToggleTheme={onToggleTheme} can={can} />
      </div>
    </header>
  );
}

/** Phones: the daily pages, each with its name. Setup pages are in the Settings menu. */
export function BottomNavigation({ can }: Pick<NavigationProps, 'can'>) {
  const items = visibleNavItems(MAIN_NAV_ITEMS, can).filter((item) => item.group === 'monitor');

  if (items.length === 0) {
    return null;
  }

  return (
    <nav
      aria-label="Main navigation"
      className="surface glass fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md rounded-2xl! p-1 shadow-lg md:hidden"
    >
      {items.map((item) => (
        <NavLink
          key={item.id}
          to={item.path}
          end={item.path === '/dashboard'}
          className={({ isActive }) =>
            cn(
              'flex min-h-13 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] leading-none',
              'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
              isActive
                ? 'bg-primary/10 dark:text-primary font-medium text-[#0b5f7c]'
                : 'text-muted-foreground',
            )
          }
        >
          <item.icon size={20} aria-hidden="true" />
          <span className="max-w-full truncate">{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

type PillNavProps = {
  items: NavItem[];
  /** Keeps each bar's sliding highlight separate. */
  group: string;
  label: string;
  className?: string;
};

function PillNav({ items, group, label, className }: PillNavProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <LayoutGroup id={group}>
      <motion.nav
        aria-label={label}
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        className={cn('surface glass flex items-center gap-1 rounded-full! p-1', className)}
      >
        {items.map((item, index) => (
          <Fragment key={item.id}>
            {index > 0 && item.group !== items[index - 1]?.group && (
              <span aria-hidden="true" className="bg-border mx-1 h-5 w-px shrink-0" />
            )}
            <PillLink item={item} />
          </Fragment>
        ))}
      </motion.nav>
    </LayoutGroup>
  );
}

/** The current page shows its icon and name; the others show only an icon, named in a tooltip. */
function PillLink({ item }: { item: NavItem }) {
  const end = item.path === '/dashboard';

  const isActive = useMatch({ path: item.path, end }) !== null;

  const link = (
    <MotionNavLink
      layout="position"
      transition={spring.indicator}
      whileTap={{ scale: 0.97 }}
      to={item.path}
      end={end}
      aria-label={item.label}
      className={cn(
        'relative flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-2.5 text-sm',
        'transition-interactive press [-webkit-tap-highlight-color:transparent] focus-visible:outline-none',
        'focus-visible:ring-ring focus-visible:ring-2',
        isActive
          ? 'dark:text-primary font-medium text-[#0b5f7c]'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      {isActive && (
        <motion.span
          layoutId="active-pill"
          transition={spring.indicator}
          aria-hidden="true"
          className="bg-primary/10 dark:bg-primary/15 absolute inset-0 rounded-full"
        />
      )}
      <item.icon size={19} weight={isActive ? 'fill' : 'regular'} aria-hidden="true" className="relative" />
      <AnimatePresence initial={false}>
        {isActive && (
          <motion.span
            key="label"
            aria-hidden="true"
            className="relative overflow-hidden whitespace-nowrap"
            initial={{ width: 0, opacity: 0, marginLeft: 0 }}
            animate={{ width: 'auto', opacity: 1, marginLeft: 8 }}
            exit={{ width: 0, opacity: 0, marginLeft: 0 }}
            transition={{
              width: { type: 'spring', stiffness: 350, damping: 32 },
              opacity: { duration: 0.19 },
              marginLeft: { duration: 0.19 },
            }}
          >
            {item.label}
          </motion.span>
        )}
      </AnimatePresence>
    </MotionNavLink>
  );

  if (isActive) {
    return link;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>
        {item.label}
      </TooltipContent>
    </Tooltip>
  );
}

function ThemeToggle({
  theme,
  onToggle,
  className,
}: {
  theme: Theme;
  onToggle: () => void;
  className?: string;
}) {
  const isDark = theme === 'dark';

  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  const Icon = isDark ? SunIcon : MoonIcon;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onToggle}
          aria-label={label}
          className={cn(
            'surface text-muted-foreground hover:text-foreground flex size-12 items-center justify-center rounded-full!',
            'transition-interactive press focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
            className,
          )}
        >
          <IconSwap swapKey={theme}>
            <Icon size={19} aria-hidden="true" />
          </IconSwap>
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Settings button with a menu of every settings page, grouped as in the settings sidebar. On phones
 * the menu also holds the theme switch, since the top bar has no room for it.
 */
function SettingsMenu({ theme, onToggleTheme, can }: NavigationProps) {
  const [open, setOpen] = useState(false);

  const groups = visibleSettingsGroups(can);

  const setupItems = visibleNavItems(MAIN_NAV_ITEMS, can).filter((item) => item.group === 'setup');

  const inSettings = useMatch({ path: '/settings', end: false }) !== null;

  const ThemeIcon = theme === 'dark' ? SunIcon : MoonIcon;

  const rowClass =
    'transition-interactive flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Settings"
          className={cn(
            'surface glass flex h-11 min-w-11 items-center justify-center gap-2 rounded-full! px-2.5 text-sm md:h-12 md:min-w-12 lg:px-4',
            'transition-interactive press focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
            inSettings || open
              ? 'dark:text-primary font-medium text-[#0b5f7c]'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <GearIcon size={19} weight={inSettings || open ? 'fill' : 'regular'} aria-hidden="true" />
          <span className="max-lg:hidden">Settings</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-64 rounded-2xl p-1.5">
        {setupItems.length > 0 && (
          <nav aria-label="Setup" className="mb-1.5 border-b pb-1.5 md:hidden">
            {setupItems.map((item) => (
              <NavLink
                key={item.id}
                to={item.path}
                onClick={() => setOpen(false)}
                className={cn(rowClass, 'text-muted-foreground hover:bg-accent hover:text-foreground')}
              >
                <item.icon size={18} aria-hidden="true" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        )}
        <nav aria-label="Settings">
          {groups.map((group, index) => (
            <div key={group.label} className={cn(index > 0 && 'mt-1.5 border-t pt-1.5')}>
              <p className="text-muted-foreground px-3 pt-1.5 pb-1 text-xs font-medium">{group.label}</p>
              <ul className="space-y-0.5">
                {group.links.map((link) => (
                  <li key={link.path}>
                    <NavLink
                      to={link.path}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          rowClass,
                          isActive
                            ? 'bg-accent text-accent-foreground font-medium'
                            : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                        )
                      }
                    >
                      <link.icon size={18} aria-hidden="true" />
                      {link.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="bg-border m-1.5 h-px md:hidden" />
        <button
          type="button"
          onClick={onToggleTheme}
          className={cn(rowClass, 'text-muted-foreground hover:bg-accent hover:text-foreground md:hidden')}
        >
          <ThemeIcon size={18} aria-hidden="true" />
          {theme === 'dark' ? 'Light theme' : 'Dark theme'}
        </button>
      </PopoverContent>
    </Popover>
  );
}
