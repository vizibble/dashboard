import type { AiClientConnection } from '@vizibble/shared/integrations';
import { useState } from 'react';

import { useDisconnectAiClient } from '@/app/pages/settings/account/hooks/use-integration-mutations';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Disconnects an app after confirmation. */
export function useAiClients() {
  const [pending, setPending] = useState<AiClientConnection | null>(null);

  const disconnect = useDisconnectAiClient();

  const confirmDisconnect = () => {
    if (!pending) {
      return;
    }
    disconnect.mutate(pending.client_id, {
      onSuccess: () => {
        toast({
          title: `${pending.name} disconnected`,
          description: 'It can no longer use your Vizibble data.',
        });
        setPending(null);
      },
      onError: (error) =>
        toast({
          title: 'Could not disconnect',
          description: getErrorMessage(error),
          variant: 'destructive',
        }),
    });
  };

  return {
    pending,
    requestDisconnect: setPending,
    cancelDisconnect: () => setPending(null),
    confirmDisconnect,
    isDisconnecting: disconnect.isPending,
  };
}
