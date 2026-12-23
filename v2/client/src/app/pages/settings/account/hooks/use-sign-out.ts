import { useMutation } from '@tanstack/react-query';

import { authClient, unwrap } from '@/app/pages/(auth)/client';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Signs out on this device and returns to the login page. */
export function useSignOut() {
  const { mutate, isPending, isSuccess } = useMutation({
    mutationFn: () => unwrap(authClient.signOut(), "Couldn't sign out."),
    // A full page load, so nothing cached is left for the next person on a shared computer.
    // Set here, not on mutate(): the auth guard may remove the page first, which would skip it.
    onSuccess: () => window.location.replace('/login'),
    onError: (cause) =>
      toast({ variant: 'destructive', title: getErrorMessage(cause, "Couldn't sign out. Try again.") }),
  });

  return { signOut: () => mutate(), isSigningOut: isPending || isSuccess };
}
