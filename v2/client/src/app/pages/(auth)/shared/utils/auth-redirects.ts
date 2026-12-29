/** Only same-app relative paths pass, so a callback parameter can't cause an open redirect. */
export function getSafeReturnPath(value: string | null | undefined, fallback = '/dashboard'): string {
  const isSafePath = (path: string): boolean => {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
      return false;
    }
    const hasControlCharacters = [...path].some(
      (char) => char.charCodeAt(0) <= 31 || char.charCodeAt(0) === 127,
    );

    if (hasControlCharacters) {
      return false;
    }
    try {
      return new URL(path, 'https://app.invalid').origin === 'https://app.invalid';
    } catch {
      return false;
    }
  };

  if (value && isSafePath(value)) {
    return value;
  }

  return isSafePath(fallback) ? fallback : '/dashboard';
}

/** Where Better Auth sends the person after verifying their email. */
export function getVerificationCallbackUrl(next: string): string {
  const safeNext = getSafeReturnPath(next);

  const url = new URL('/verify-email', window.location.origin);

  url.searchParams.set('next', safeNext);

  return url.toString();
}

/** Page the password reset email links to. Better Auth appends the token. */
export function getResetPasswordRedirectUrl(): string {
  return new URL('/reset-password', window.location.origin).toString();
}

/** Router state passed to the check-email page. */
export type CheckEmailState = {
  email?: string;
  next?: string;
};

type AuthFlowParams = {
  invitationId: string | null;
  /** Where to go once authenticated. */
  next: string;
  /** Query to carry between login and signup links. */
  authQuery: string;
};

export function getAuthFlowParams(searchParams: URLSearchParams, fallback: string): AuthFlowParams {
  const invitationId = searchParams.get('invitationId');

  const returnTo = getSafeReturnPath(searchParams.get('returnTo'), fallback);

  const authParams = new URLSearchParams();

  if (invitationId) {
    authParams.set('invitationId', invitationId);
  }
  if (searchParams.has('returnTo')) {
    authParams.set('returnTo', returnTo);
  }
  const next = invitationId ? `/accept-invitation?id=${encodeURIComponent(invitationId)}` : returnTo;

  return { invitationId, next, authQuery: authParams.toString() };
}
