import { useQuery } from '@tanstack/react-query';

import { authClient } from '@/app/pages/(auth)/client';
import { friendlyMessage, UserMessageError } from '@/app/shared/utils/api/error-message';

/** Public details (e.g. name) of the OAuth client requesting consent. */
export function useOAuthClient(clientId: string) {
  return useQuery({
    queryKey: ['oauth-client', clientId],
    queryFn: async () => {
      const result = await authClient.oauth2.publicClient({
        query: { client_id: clientId },
      });

      if (result.error || !result.data) {
        throw new UserMessageError(
          friendlyMessage(result.error?.message, result.error?.status, "Couldn't identify this app."),
        );
      }

      return result.data;
    },
    enabled: Boolean(clientId),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}
