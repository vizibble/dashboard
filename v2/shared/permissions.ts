import { createAccessControl } from 'better-auth/plugins/access';
import { adminAc, defaultStatements, memberAc, ownerAc } from 'better-auth/plugins/organization/access';

/**
 * The API, the UI and both Better Auth plugins all use these permissions.
 *
 * `organization`, `member`, `invitation`, `team` and `ac` belong to Better Auth. Its own endpoints
 * check those exact names, so don't rename them. Some aren't obvious:
 *   inviting someone needs invitation: create
 *   removing someone needs member: delete
 *   changing a role needs member: update
 * Any member can see the organisation and who's in it.
 */
export const statements = {
  ...defaultStatements,
  settings: ['read', 'update'],
  // Timezone, day start and shifts
  production: ['read', 'update'],
  location: ['read', 'create', 'update', 'delete'],
  device: ['read', 'create', 'update', 'delete'],
  template: ['read', 'create', 'update', 'delete'],
  telemetry: ['read'],
  dashboard: ['read', 'create', 'update', 'delete'],
  report: ['read', 'create', 'update', 'delete'],
  alert: ['read', 'create', 'update', 'delete'],
  // Operator, grade and so on, plus recorded stops
  context: ['read', 'update', 'delete'],
  // Pick lists: operators, items, stop reasons
  list: ['update'],
} as const;

export const ac = createAccessControl(statements);

/**
 * Made for small factories, where one or two people run the plant and a few others keep an eye on it.
 *   owner: the proprietor or director. Can do everything, including delete the organisation.
 *   admin: the plant manager, shown as "Manager". Runs the team and settings with the owner.
 *   engineer: a technician. Sets up devices, sensors and dashboards.
 *   supervisor: runs a shift or line. Records jobs and stops, and looks after the pick lists.
 *   member: quality, accounts and so on, shown as "Viewer". Can only look.
 * Better Auth falls back to `member`, so someone added without a role can't change anything.
 */

const readOnly = {
  settings: ['read'],
  production: ['read'],
  location: ['read'],
  device: ['read'],
  template: ['read'],
  telemetry: ['read'],
  dashboard: ['read'],
  report: ['read'],
  alert: ['read'],
  context: ['read'],
} as const;

const fullResources = {
  location: ['read', 'create', 'update', 'delete'],
  device: ['read', 'create', 'update', 'delete'],
  template: ['read', 'create', 'update', 'delete'],
  telemetry: ['read'],
  dashboard: ['read', 'create', 'update', 'delete'],
  report: ['read', 'create', 'update', 'delete'],
  alert: ['read', 'create', 'update', 'delete'],
  context: ['read', 'update', 'delete'],
  list: ['update'],
} as const;

export const owner = ac.newRole({
  ...ownerAc.statements,
  ...fullResources,
  settings: ['read', 'update'],
  production: ['read', 'update'],
});

export const admin = ac.newRole({
  ...adminAc.statements,
  ...fullResources,
  settings: ['read', 'update'],
  production: ['read', 'update'],
});

export const engineer = ac.newRole({
  ...memberAc.statements,
  ...fullResources,
  settings: ['read'],
  production: ['read', 'update'],
});

export const supervisor = ac.newRole({
  ...memberAc.statements,
  ...readOnly,
  context: ['read', 'update'],
  list: ['update'],
});

export const member = ac.newRole({
  ...memberAc.statements,
  ...readOnly,
});

export const roles = { owner, admin, engineer, supervisor, member };

export type RoleName = keyof typeof roles;
export type Statements = typeof statements;
export type Permissions = {
  [R in keyof Statements]?: Statements[R][number][];
};

/** Highest first, for the role picker. */
export const assignableRoles = [
  'owner',
  'admin',
  'engineer',
  'supervisor',
  'member',
] as const satisfies readonly RoleName[];

export type AssignableRole = (typeof assignableRoles)[number];

export const roleLabels: Record<RoleName, string> = {
  owner: 'Owner',
  admin: 'Manager',
  engineer: 'Engineer',
  supervisor: 'Supervisor',
  member: 'Viewer',
};

export const roleDescriptions: Record<AssignableRole, string> = {
  owner: 'Full control, including deleting the organisation.',
  admin: 'Manages the team, settings and everything in the plant.',
  engineer: 'Sets up devices, sensors, templates and dashboards.',
  supervisor: 'Records jobs and stops, and manages the lists people pick from.',
  member: "Watches dashboards and live readings. Can't change anything.",
};

/**
 * Better Auth stores several roles as "admin,member", and any one of them is enough.
 * This trusts the role you pass in, so on the server read the membership from the database first.
 */
export function roleHasPermission(role: string | null | undefined, permissions: Permissions): boolean {
  if (!role) {
    return false;
  }

  return role.split(',').some((name) => {
    const definition = roles[name.trim() as RoleName];

    return definition?.authorize(permissions).success ?? false;
  });
}
