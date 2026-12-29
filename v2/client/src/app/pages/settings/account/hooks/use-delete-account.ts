import { useMutation, useQuery } from '@tanstack/react-query';
import { deleteAccountMessage } from '@vizibble/shared/auth';

import { authClient, unwrap } from '@/app/pages/(auth)/client';
import { UserMessageError } from '@/app/shared/utils/api/error-message';

/** Whether this person signs in with a password, which deleting the account then asks for. */
export function useHasPassword(enabled: boolean) {
  return useQuery({
    queryKey: ['account', 'has-password'],
    queryFn: async () => {
      const accounts = await unwrap(authClient.listAccounts(), "Couldn't load your account.");

      return accounts.some((account) => account.providerId === 'credential');
    },
    enabled,
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: async (password: string) => {
      const { error } = await authClient.deleteUser(password ? { password } : {});

      if (error) {
        throw new UserMessageError(deleteAccountMessage(error.code));
      }
    },
    // A full page load, so nothing cached is left behind.
    onSuccess: () => window.location.replace('/login'),
  });
}
