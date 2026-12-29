import type { WhatsappConnection, WhatsappLinkCode } from '@vizibble/shared/integrations';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import {
  useCreateWhatsappLinkCode,
  useUnlinkWhatsapp,
} from '@/app/pages/settings/account/hooks/use-integration-mutations';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Generates a single-use WhatsApp link code and unlinks a number after confirmation. */
export function useWhatsappLinking() {
  const [linkCode, setLinkCode] = useState<WhatsappLinkCode | null>(null);

  const { organisation } = useOrganisationContext();

  const createCode = useCreateWhatsappLinkCode();

  const unlink = useUnlinkWhatsapp();

  const [pendingUnlink, setPendingUnlink] = useState<WhatsappConnection | null>(null);

  const startLinking = () =>
    createCode.mutate(organisation.id, {
      onSuccess: (code) => setLinkCode(code),
      onError: (error) =>
        toast({
          title: 'Could not start linking',
          description: getErrorMessage(error),
          variant: 'destructive',
        }),
    });

  const confirmUnlink = () => {
    if (!pendingUnlink) {
      return;
    }
    unlink.mutate(pendingUnlink.id, {
      onSuccess: () => {
        toast({
          title: 'Phone disconnected',
          description: `${pendingUnlink.phone} can no longer use Vera.`,
        });
        setPendingUnlink(null);
      },
      onError: (error) =>
        toast({
          title: "Couldn't disconnect",
          description: getErrorMessage(error),
          variant: 'destructive',
        }),
    });
  };

  return {
    linkCode,
    isCreatingCode: createCode.isPending,
    startLinking,
    stopLinking: () => setLinkCode(null),
    pendingUnlink,
    requestUnlink: setPendingUnlink,
    cancelUnlink: () => setPendingUnlink(null),
    confirmUnlink,
    isUnlinking: unlink.isPending,
  };
}
