import {
  useCancelInvitation,
  useInviteMember,
} from '@/app/pages/(organisation)/members/hooks/use-member-mutations';
import type { Invitation } from '@/app/pages/(organisation)/members/types';
import { primaryRole } from '@/app/pages/(organisation)/shared/lib/roles';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Resend and cancel workflows for pending invitations. */
export function useInvitationActions() {
  const cancelInvitation = useCancelInvitation();

  const resendInvitation = useInviteMember();

  const resend = async (invitation: Invitation) => {
    try {
      await resendInvitation.mutateAsync({
        email: invitation.email,
        role: primaryRole(invitation.role ?? 'member'),
        resend: true,
      });
      toast({
        variant: 'success',
        title: 'Invitation resent',
        description: `We emailed ${invitation.email} again.`,
      });
    } catch (cause: unknown) {
      toast({
        variant: 'destructive',
        title: "Couldn't resend invitation",
        description: getErrorMessage(cause),
      });
    }
  };

  const cancel = async (invitation: Invitation) => {
    try {
      await cancelInvitation.mutateAsync(invitation.id);
      toast({
        variant: 'success',
        title: 'Invitation cancelled',
        description: `${invitation.email} can no longer join.`,
      });
    } catch (cause: unknown) {
      toast({
        variant: 'destructive',
        title: "Couldn't cancel invitation",
        description: getErrorMessage(cause),
      });
    }
  };

  return {
    resend,
    isResending: resendInvitation.isPending,
    cancel,
    isCancelling: cancelInvitation.isPending,
  };
}
