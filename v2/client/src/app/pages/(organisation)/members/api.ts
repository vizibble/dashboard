import type { AssignableRole } from '@vizibble/shared/permissions';

import { authClient, unwrap } from '@/app/pages/(auth)/client';

/** Input for inviting a member. `resend` sends a fresh invitation to an address that already has one. */
export type InviteMemberInput = { email: string; role: AssignableRole; resend?: boolean };
/** Input for changing a member's role. */
export type UpdateMemberRoleInput = { memberId: string; role: AssignableRole };

export function getMembers(organizationId: string) {
  return unwrap(
    authClient.organization.listMembers({ query: { organizationId, limit: 1000 } }),
    "Couldn't load members.",
  );
}

export function getInvitations(organizationId: string) {
  return unwrap(
    authClient.organization.listInvitations({ query: { organizationId } }),
    "Couldn't load invitations.",
  );
}

export function inviteMember(organizationId: string, input: InviteMemberInput) {
  return unwrap(
    authClient.organization.inviteMember({
      email: input.email,
      role: input.role,
      resend: input.resend,
      organizationId,
    }),
    "Couldn't send the invitation.",
  );
}

export function cancelInvitation(invitationId: string) {
  return unwrap(
    authClient.organization.cancelInvitation({ invitationId }),
    "Couldn't cancel the invitation.",
  );
}

export function updateMemberRole(organizationId: string, input: UpdateMemberRoleInput) {
  return unwrap(
    authClient.organization.updateMemberRole({ memberId: input.memberId, role: input.role, organizationId }),
    "Couldn't change the role.",
  );
}

export function removeMember(organizationId: string, memberId: string) {
  return unwrap(
    authClient.organization.removeMember({ memberIdOrEmail: memberId, organizationId }),
    "Couldn't remove the member.",
  );
}
