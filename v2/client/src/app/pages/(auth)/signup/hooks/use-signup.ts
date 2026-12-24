import { authClient } from '@/app/pages/(auth)/client';
import { getAuthErrorMessage, logAuthFailure } from '@/app/pages/(auth)/shared/utils/auth-errors';
import {
  getAuthFlowParams,
  getVerificationCallbackUrl,
  type CheckEmailState,
} from '@/app/pages/(auth)/shared/utils/auth-redirects';
import type { SignupInput } from '@/app/pages/(auth)/signup/schemas/signup-schema';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

/** Sign-up form submission. Keeps the invitation and the return path across the flow. */
export function useSignup() {
  const navigate = useNavigate();

  const [searchParams] = useSearchParams();

  const { invitationId, next, authQuery } = getAuthFlowParams(searchParams, '/organisation/setup');

  const [submitError, setSubmitError] = useState<string>();

  const callbackURL = `${window.location.origin}${next}`;

  const onSubmit = async (data: SignupInput) => {
    setSubmitError(undefined);
    try {
      const result = await authClient.signUp.email({
        ...data,
        callbackURL: getVerificationCallbackUrl(next),
      });

      if (result.error) {
        setSubmitError(
          getAuthErrorMessage(
            result.error,
            'Too many attempts. Wait a minute and try again.',
            "Couldn't create your account.",
          ),
        );

        return;
      }
      // Same screen whether or not the email was already registered
      const state: CheckEmailState = { email: data.email, next };

      void navigate('/check-email', { state });
    } catch (cause) {
      logAuthFailure(cause);
      setSubmitError("Couldn't create your account.");
    }
  };

  return { onSubmit, submitError, setSubmitError, invitationId, authQuery, callbackURL };
}
