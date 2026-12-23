import type { Icon } from '@phosphor-icons/react';
import {
  BellIcon,
  CubeIcon,
  FactoryIcon,
  FileTextIcon,
  GearIcon,
  ListChecksIcon,
  MapPinIcon,
  PlugsConnectedIcon,
  SquaresFourIcon,
  StackIcon,
  UserCircleIcon,
  UsersIcon,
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
    label: 'Machines',
    path: '/devices',
    icon: CubeIcon,
    permission: { device: ['read'] },
  },
  {
    id: 'job-cards',
    group: 'monitor',
    label: 'Shop floor',
    path: '/job-cards',
    icon: FactoryIcon,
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
    id: 'production-setup',
    group: 'setup',
    label: 'Production setup',
    path: '/production-setup',
    icon: ListChecksIcon,
    permission: { production: ['read'] },
  },
] as const satisfies readonly NavItem[];

type SettingsLink = { path: string; label: string; icon: Icon; permission?: Permissions };

/** Settings pages for the top-bar menu and the settings sidebar: personal first, then the organisation's. */
const SETTINGS_GROUPS: { label: string; links: SettingsLink[] }[] = [
  {
    label: 'You',
    links: [
      { path: '/settings/profile', label: 'Profile', icon: UserCircleIcon },
      { path: '/settings/integrations', label: 'AI & WhatsApp', icon: PlugsConnectedIcon },
    ],
  },
  {
    label: 'Organisation',
    links: [
      {
        path: '/settings/organisation',
        label: 'Organisation',
        icon: GearIcon,
        permission: { settings: ['read'] },
      },
      { path: '/settings/members', label: 'Members', icon: UsersIcon },
    ],
  },
];

/** Settings groups with the pages this member may not open removed. */
export function visibleSettingsGroups(can: Can) {
  return SETTINGS_GROUPS.map((group) => ({
    ...group,
    links: group.links.filter((link) => !link.permission || can(link.permission)),
  })).filter((group) => group.links.length > 0);
}

/** Filters nav items down to those the current member may open. */
export function visibleNavItems(items: readonly NavItem[], can: Can): NavItem[] {
  return items.filter((item) => !item.permission || can(item.permission));
}
