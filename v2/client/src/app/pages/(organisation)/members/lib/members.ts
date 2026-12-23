import { roleLabels, statements, type Permissions } from '@vizibble/shared/permissions';

import { hasRole, OWNER, primaryRole } from '@/app/pages/(organisation)/shared/lib/roles';

type Resource = keyof typeof statements;

type SearchableMember = { role: string; user: { name: string; email: string } };
type InvitationLike = { status: string; expiresAt: Date | string };

const RESOURCE_LABELS: [Resource, string][] = [
  ['organization', 'Company details'],
  ['member', 'Team members'],
  ['invitation', 'Invites'],
  ['settings', 'Settings'],
  ['production', 'Production setup'],
  ['location', 'Locations'],
  ['device', 'Machines'],
  ['template', 'Templates'],
  ['telemetry', 'Live readings'],
  ['dashboard', 'Dashboards'],
  ['report', 'Reports'],
  ['alert', 'Alerts'],
  ['context', 'Job cards and stops'],
  ['list', 'Operator and item lists'],
];

/** Better Auth has no read action for these; every member of the organisation can see them. */
const MEMBERSHIP_READ: Resource[] = ['organization', 'member'];

export const ACCESS_COLUMNS = [
  { id: 'read', label: 'See', actions: ['read'] },
  { id: 'create', label: 'Add', actions: ['create'] },
  { id: 'update', label: 'Change', actions: ['update'] },
  { id: 'delete', label: 'Remove', actions: ['delete', 'cancel'] },
] as const;

/** `undefined` when the resource has no such action, otherwise whether it is allowed. */
export type AccessCell = boolean | undefined;

type AccessRow = {
  resource: Resource;
  label: string;
  cells: AccessCell[];
};

/** Rows of what the current role can do per resource, for the permissions table. */
export function getAccessMatrix(can: (permissions: Permissions) => boolean): AccessRow[] {
  return RESOURCE_LABELS.map(([resource, label]) => {
    const available: readonly string[] = statements[resource];

    const cells = ACCESS_COLUMNS.map((column) => {
      if (column.id === 'read' && MEMBERSHIP_READ.includes(resource)) {
        return true;
      }

      const action = column.actions.find((item) => available.includes(item));

      return action === undefined ? undefined : can({ [resource]: [action] });
    });

    return { resource, label, cells };
  });
}

/** Whether the invitation is still pending and has not expired. */
export function isPendingInvitation(invitation: InvitationLike, now = new Date()): boolean {
  if (invitation.status !== 'pending') {
    return false;
  }

  return new Date(invitation.expiresAt) > now;
}

/** Members matching the search text, or everyone when it is empty. */
export function filterMembers<T extends SearchableMember>(members: T[], search: string): T[] {
  const query = search.trim().toLowerCase();

  if (!query) {
    return members;
  }

  return members.filter(
    (member) =>
      member.user.name.toLowerCase().includes(query) ||
      member.user.email.toLowerCase().includes(query) ||
      roleLabels[primaryRole(member.role)].toLowerCase().includes(query),
  );
}

/** Number of members who are owners. */
export function countOwners(members: { role: string }[]): number {
  return members.filter((member) => hasRole(member.role, OWNER)).length;
}

type TargetRules = {
  isSelf: boolean;
  targetRole: string;
  viewerIsOwner: boolean;
};

/**
 * Self-changes go through ownership transfer (another owner) only; Better Auth
 * also blocks non-owners from touching owners and demoting the last owner.
 */
export function canEditMemberRole({
  canChangeRoles,
  isSelf,
  targetRole,
  viewerIsOwner,
}: TargetRules & { canChangeRoles: boolean }) {
  if (!canChangeRoles || isSelf) {
    return false;
  }

  return viewerIsOwner || !hasRole(targetRole, OWNER);
}

/** Why the remove action is unavailable, or `null` when it is allowed. */
export function removeBlockedReason({
  canRemove,
  isSelf,
  targetRole,
  viewerIsOwner,
  ownerCount,
}: TargetRules & { canRemove: boolean; ownerCount: number }): string | null {
  if (!canRemove) {
    return "You don't have permission to remove members";
  }
  if (isSelf) {
    return "You can't remove yourself";
  }
  if (!hasRole(targetRole, OWNER)) {
    return null;
  }
  if (ownerCount <= 1) {
    return "The only owner can't be removed";
  }

  return viewerIsOwner ? null : 'Only owners can remove other owners';
}

/** Whether the viewer may resend this invitation. */
export function canResendInvitation({
  canInvite,
  invitationRole,
  viewerIsOwner,
}: {
  canInvite: boolean;
  invitationRole: string;
  viewerIsOwner: boolean;
}) {
  if (!canInvite) {
    return false;
  }

  return viewerIsOwner || primaryRole(invitationRole) !== OWNER;
}
