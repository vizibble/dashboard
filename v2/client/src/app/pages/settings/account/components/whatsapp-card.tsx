import { PlusIcon } from '@phosphor-icons/react';
import type { WhatsappConnection } from '@vizibble/shared/integrations';

import { ConnectionRow } from '@/app/pages/settings/account/components/connection-row';
import { WhatsAppLogo } from '@/app/pages/settings/account/components/icons';
import { WhatsappDialog } from '@/app/pages/settings/account/components/whatsapp-dialog';
import { useWhatsappLinking } from '@/app/pages/settings/account/hooks/use-whatsapp-linking';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { FormSection } from '@/app/shared/components/layout/form-view';
import { Button } from '@/app/shared/components/ui/button';
import { formatDate } from '@/app/shared/utils/time/format-date';

type WhatsappCardProps = {
  whatsappNumber: string | null;
  connections: WhatsappConnection[];
};

/** When the phone was connected and last used. */
function phoneText({ linked_at, last_used_at }: WhatsappConnection) {
  const connected = `Connected ${formatDate(linked_at)}`;

  return last_used_at ? `${connected} · Last used ${formatDate(last_used_at)}` : connected;
}

/** Phones that can ask Vera, and linking a new one by QR code. */
export function WhatsappCard({ whatsappNumber, connections }: WhatsappCardProps) {
  const {
    linkCode,
    isCreatingCode,
    startLinking,
    stopLinking,
    pendingUnlink,
    requestUnlink,
    cancelUnlink,
    confirmUnlink,
    isUnlinking,
  } = useWhatsappLinking();

  return (
    <FormSection
      title="WhatsApp"
      description={
        whatsappNumber
          ? 'Ask questions and make changes by message. It only sees what your account can see.'
          : 'Not available for your organisation yet. Contact support to turn it on.'
      }
      columns={1}
      actions={
        whatsappNumber && (
          <Button size="sm" variant="outline" onClick={startLinking} loading={isCreatingCode}>
            <PlusIcon aria-hidden="true" /> Connect phone
          </Button>
        )
      }
    >
      {connections.length > 0 && (
        <ul className="divide-y">
          {connections.map((connection) => (
            <ConnectionRow
              key={connection.id}
              icon={<WhatsAppLogo />}
              name={connection.phone}
              detail={phoneText(connection)}
              action={
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Disconnect ${connection.phone}`}
                  onClick={() => requestUnlink(connection)}
                >
                  Disconnect
                </Button>
              }
            />
          ))}
        </ul>
      )}

      {linkCode && (
        <WhatsappDialog
          linkCode={linkCode}
          connectedIds={connections.map((connection) => connection.id)}
          onNewCode={startLinking}
          isCreatingCode={isCreatingCode}
          onClose={stopLinking}
        />
      )}
      <ConfirmDialog
        open={pendingUnlink !== null}
        onClose={cancelUnlink}
        onConfirm={confirmUnlink}
        title="Disconnect WhatsApp?"
        description={`${pendingUnlink?.phone ?? 'This number'} will no longer get alerts or answers from Vera.`}
        confirmLabel="Disconnect"
        destructive
        isPending={isUnlinking}
      />
    </FormSection>
  );
}
