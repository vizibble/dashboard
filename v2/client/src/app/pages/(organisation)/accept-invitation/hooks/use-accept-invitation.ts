import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { authClient } from '@/app/pages/(auth)/client';
import { friendlyMessage, getErrorMessage } from '@/app/shared/utils/api/error-message';

type InvitationState =
  | { status: 'checking' }
  | { status: 'authentication-required' }
  | { status: 'accepting' }
  | { status: 'error'; message: string };

/** Checks the sign-in state, accepts the invitation and reports progress as a status. */
export function useAcceptInvitation(invitationId: string | null) {
  const navigate = useNavigate();

  const [state, setState] = useState<InvitationState>(() =>
    invitationId
      ? { status: 'checking' }
      : {
          status: 'error',
          message: 'This invitation link is incomplete.',
        },
  );

  useEffect(() => {
    if (!invitationId) {
      return;
    }
    const validInvitationId = invitationId;

    let active = true;

    async function processInvitation() {
      try {
        const sessionResult = await authClient.getSession();

        if (!active) {
          return;
        }
        if (sessionResult.error) {
          setState({
            status: 'error',
            message: friendlyMessage(
              sessionResult.error.message,
              sessionResult.error.status,
              "Couldn't check your sign-in status.",
            ),
          });

          return;
        }
        if (!sessionResult.data?.user) {
          setState({ status: 'authentication-required' });

          return;
        }
        setState({ status: 'accepting' });
        const result = await authClient.organization.acceptInvitation({
          invitationId: validInvitationId,
        });

        if (!active) {
          return;
        }
        if (result.error) {
          setState({
            status: 'error',
            message: friendlyMessage(
              result.error.message,
              result.error.status,
              "Couldn't accept the invitation.",
            ),
          });

          return;
        }
        void navigate('/dashboard', { replace: true });
      } catch (cause: unknown) {
        if (!active) {
          return;
        }
        setState({
          status: 'error',
          message: getErrorMessage(cause, "Couldn't process the invitation."),
        });
      }
    }

    void processInvitation();

    return () => {
      active = false;
    };
  }, [invitationId, navigate]);

  return { state };
}
