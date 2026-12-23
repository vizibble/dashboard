import { PlusIcon } from '@phosphor-icons/react';
import type { WhatsappConnection, WhatsappLinkCode } from '@vizibble/shared/integrations';
import { QRCodeSVG } from 'qrcode.react';

import { ConnectionRow } from '@/app/pages/settings/account/components/connection-row';
import { WhatsAppLogo } from '@/app/pages/settings/account/components/icons';
import { useWhatsappLinking } from '@/app/pages/settings/account/hooks/use-whatsapp-linking';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { FormSection } from '@/app/shared/components/layout/form-view';
import { Button } from '@/app/shared/components/ui/button';
import { formatDate } from '@/app/shared/utils/time/format-date';

type WhatsappCardProps = {
  whatsappNumber: string | null;
  connections: WhatsappConnection[];
  linkCode: WhatsappLinkCode | null;
  onLinkCode: (code: WhatsappLinkCode | null) => void;
};

function formatExpiry(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Phones that can ask Vera, and linking a new one by QR code. */
export function WhatsappCard({ whatsappNumber, connections, linkCode, onLinkCode }: WhatsappCardProps) {
  const {
    secondsLeft,
    expired,
    isCreatingCode,
    startLinking,
    cancelLinking,
    pendingUnlink,
    requestUnlink,
    cancelUnlink,
    confirmUnlink,
    isUnlinking,
  } = useWhatsappLinking(linkCode, onLinkCode);

  return (
    <FormSection
      title="WhatsApp"
      description={
        whatsappNumber
          ? 'Ask about devices, production and alerts from your phone.'
          : 'Not available for your organisation yet. Contact support to turn it on.'
      }
      columns={1}
      actions={
        whatsappNumber &&
        !linkCode && (
          <Button size="sm" variant="outline" onClick={startLinking} loading={isCreatingCode}>
            <PlusIcon aria-hidden="true" /> Connect phone
          </Button>
        )
      }
    >
      {linkCode && !expired && (
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          {/* White in both themes, so cameras can read it. */}
          <div className="shrink-0 rounded-xl border bg-white p-3">
            <QRCodeSVG value={linkCode.whatsapp_url} size={148} level="M" />
          </div>
          <div className="space-y-3 text-sm">
            <ol className="list-decimal space-y-1 pl-5">
              <li>Scan the code with your phone camera.</li>
              <li>
                WhatsApp opens with a message ready. Tap <b>Send</b>.
              </li>
            </ol>
            <p className="text-muted-foreground tabular-nums">Expires in {formatExpiry(secondsLeft)}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" asChild>
                <a href={linkCode.whatsapp_url} target="_blank" rel="noopener noreferrer">
                  Open WhatsApp here
                </a>
              </Button>
              <Button size="sm" variant="ghost" onClick={cancelLinking}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {expired && (
        <div className="bg-tint-amber text-tint-amber-foreground flex items-center justify-between gap-3 rounded-lg py-2 pr-2 pl-4 text-sm">
          The code expired.
          <Button size="sm" variant="outline" onClick={startLinking} loading={isCreatingCode}>
            Get a new code
          </Button>
        </div>
      )}

      {connections.length > 0 && (
        <ul className="divide-y">
          {connections.map((connection) => (
            <ConnectionRow
              key={connection.id}
              icon={<WhatsAppLogo />}
              name={connection.phone}
              detail={`Connected ${formatDate(connection.linked_at)}`}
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
