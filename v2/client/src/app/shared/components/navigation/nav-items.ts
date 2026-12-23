import type { Icon } from '@phosphor-icons/react';
import {
  BellIcon,
  BuildingsIcon,
  ClipboardTextIcon,
  CubeIcon,
  FileTextIcon,
  ListChecksIcon,
  MapPinIcon,
  SquaresFourIcon,
  StackIcon,
  UserCircleIcon,
} from '@phosphor-icons/react';
import type { Permissions } from '@vizibble/shared/permissions';

/** Whether the current member's role allows the permissions. */
export type Can = (permissions: Permissions) => boolean;

/** A destination in the top bar and the phone bottom bar. */
export type NavItem = {
  id: string;
  label: string;
  path: string;
  icon: Icon;
  /** Hidden from members whose role lacks these permissions. */
  permission?: Permissions;
  /** Main bar only: items of a new group start after a divider. */
  group?: 'monitor' | 'setup';
};

/** Monitor (daily use) first, then Setup (done once); the bar draws a divider between groups. */
export const MAIN_NAV_ITEMS = [
  {
    id: 'dashboard',
    group: 'monitor',
    label: 'Dashboards',
    path: '/dashboard',
    icon: SquaresFourIcon,
    permission: { dashboard: ['read'] },
  },
  {
    id: 'devices',
    group: 'monitor',
    label: 'Devices',
    path: '/devices',
    icon: CubeIcon,
    permission: { device: ['read'] },
  },
  {
    id: 'job-cards',
    group: 'monitor',
    label: 'Jobs',
    path: '/job-cards',
    icon: ClipboardTextIcon,
    permission: { context: ['read'] },
  },
  {
    id: 'alerts',
    group: 'monitor',
    label: 'Alerts',
    path: '/alerts',
    icon: BellIcon,
    permission: { alert: ['read'] },
  },
  {
    id: 'reports',
    group: 'monitor',
    label: 'Reports',
    path: '/reports',
    icon: FileTextIcon,
    permission: { report: ['read'] },
  },
  {
    id: 'locations',
    group: 'setup',
    label: 'Locations',
    path: '/locations',
    icon: MapPinIcon,
    permission: { location: ['read'] },
  },
  {
    id: 'templates',
    group: 'setup',
    label: 'Templates',
    path: '/templates',
    icon: StackIcon,
    permission: { template: ['read'] },
  },
  {
    id: 'shifts-and-lists',
    group: 'setup',
    label: 'Shifts and lists',
    path: '/shifts-and-lists',
    icon: ListChecksIcon,
    permission: { production: ['read'] },
  },
] as const satisfies readonly NavItem[];

/** Settings pages for the top-bar menu: the person's own first, then the whole team's. */
export const SETTINGS_NAV_ITEMS = [
  { id: 'account', label: 'My account', path: '/settings/account', icon: UserCircleIcon },
  {
    id: 'organisation',
    label: 'Organisation',
    path: '/settings/organisation',
    icon: BuildingsIcon,
    permission: { settings: ['read'] },
  },
] as const satisfies readonly NavItem[];

/** Filters nav items down to those the current member may open. */
export function visibleNavItems(items: readonly NavItem[], can: Can): NavItem[] {
  return items.filter((item) => !item.permission || can(item.permission));
}
