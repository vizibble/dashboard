import { roleLabels, type AssignableRole } from '@vizibble/shared/permissions';
import { useState } from 'react';

import {
  useRemoveMember,
  useUpdateMemberRole,
} from '@/app/pages/(organisation)/members/hooks/use-member-mutations';
import type { Member } from '@/app/pages/(organisation)/members/types';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** A role change waiting for confirmation. */
export type RoleChange = { member: Member; role: AssignableRole };

/** Confirm dialog state and workflows for changing a member's role or removing them. */
export function useMemberRowActions() {
  const updateRole = useUpdateMemberRole();

  const removeMember = useRemoveMember();

  const [removing, setRemoving] = useState<Member | null>(null);

  const [roleChange, setRoleChange] = useState<RoleChange | null>(null);

  const confirmRoleChange = async () => {
    if (!roleChange) {
      return;
    }
    try {
      await updateRole.mutateAsync({
        memberId: roleChange.member.id,
        role: roleChange.role,
      });
      toast({
        variant: 'success',
        title: 'Role updated',
        description: `${roleChange.member.user.name} is now ${roleLabels[roleChange.role].toLowerCase()}.`,
      });
      setRoleChange(null);
    } catch (cause: unknown) {
      toast({
        variant: 'destructive',
        title: "Couldn't change role",
        description: getErrorMessage(cause),
      });
    }
  };

  const confirmRemove = async () => {
    if (!removing) {
      return;
    }
    try {
      await removeMember.mutateAsync(removing.id);
      toast({
        variant: 'success',
        title: 'Member removed',
        description: `${removing.user.name} no longer has access.`,
      });
      setRemoving(null);
    } catch (cause: unknown) {
      toast({
        variant: 'destructive',
        title: "Couldn't remove member",
        description: getErrorMessage(cause),
      });
    }
  };

  return {
    roleChange,
    requestRoleChange: setRoleChange,
    closeRoleChange: () => setRoleChange(null),
    confirmRoleChange,
    isChangingRole: updateRole.isPending,
    removing,
    requestRemove: setRemoving,
    closeRemove: () => setRemoving(null),
    confirmRemove,
    isRemoving: removeMember.isPending,
  };
}
