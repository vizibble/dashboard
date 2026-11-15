import { roleLabels, statements, type Permissions } from '@vizibble/shared/permissions';

import { hasRole, OWNER, primaryRole } from '@/app/pages/(organisation)/shared/lib/roles';

type Resource = keyof typeof statements;

type SearchableMember = { role: string; user: { name: string; email: string } };
type InvitationLike = { status: string; expiresAt: Date | string };

const RESOURCE_LABELS: [Resource, string][] = [
  ['organization', 'Organisation'],
  ['member', 'Members'],
  ['invitation', 'Invitations'],
  ['settings', 'Settings'],
  ['location', 'Locations'],
  ['device', 'Devices'],
  ['template', 'Templates'],
  ['telemetry', 'Telemetry'],
  ['dashboard', 'Dashboards'],
];

export const ACCESS_COLUMNS = [
  { id: 'read', label: 'View', actions: ['read'] },
  { id: 'create', label: 'Create', actions: ['create'] },
  { id: 'update', label: 'Edit', actions: ['update'] },
  { id: 'delete', label: 'Delete', actions: ['delete', 'cancel'] },
] as const;

/** `undefined` when the resource has no such action, otherwise whether it is allowed. */
export type AccessCell = boolean | undefined;

export type AccessRow = {
  resource: Resource;
  label: string;
  cells: AccessCell[];
};

export function getAccessMatrix(can: (permissions: Permissions) => boolean): AccessRow[] {
  return RESOURCE_LABELS.map(([resource, label]) => {
    const available: readonly string[] = statements[resource];

    const cells = ACCESS_COLUMNS.map((column) => {
      const action = column.actions.find((item) => available.includes(item));

      return action === undefined ? undefined : can({ [resource]: [action] });
    });

    return { resource, label, cells };
  });
}

export function isPendingInvitation(invitation: InvitationLike, now = new Date()): boolean {
  if (invitation.status !== 'pending') {
    return false;
  }

  return new Date(invitation.expiresAt) > now;
}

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

export function canRemoveMember(rules: TargetRules & { canRemove: boolean; ownerCount: number }) {
  return removeBlockedReason(rules) === null;
}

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
