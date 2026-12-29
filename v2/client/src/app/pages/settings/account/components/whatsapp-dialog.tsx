import type { WhatsappLinkCode } from '@vizibble/shared/integrations';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';

import { ConnectStatus, Step } from '@/app/pages/settings/account/components/connect-steps';
import { WhatsAppLogo } from '@/app/pages/settings/account/components/icons';
import { useIntegrations } from '@/app/pages/settings/account/hooks/use-integration-queries';
import { useSecondsLeft } from '@/app/pages/settings/account/hooks/use-seconds-left';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';

function formatExpiry(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

type WhatsappDialogProps = {
  linkCode: WhatsappLinkCode;
  /** Phones already connected when this opened, so a new one can be noticed. */
  connectedIds: string[];
  onNewCode: () => void;
  isCreatingCode: boolean;
  onClose: () => void;
};

/** Links a phone: scan (or tap, on the phone itself), send the ready message, done. */
export function WhatsappDialog({
  linkCode,
  connectedIds,
  onNewCode,
  isCreatingCode,
  onClose,
}: WhatsappDialogProps) {
  const [before] = useState(() => new Set(connectedIds));

  const { data } = useIntegrations(true);

  const connected = data?.whatsapp.find((link) => !before.has(link.id));

  const secondsLeft = useSecondsLeft(linkCode.expires_at);

  const expired = secondsLeft === 0;

  const waiting = expired ? 'idle' : 'waiting';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 pr-8">
            <WhatsAppLogo className="shrink-0" />
            {connected ? 'WhatsApp is connected' : 'Connect WhatsApp'}
          </DialogTitle>
        </DialogHeader>

        {!connected && expired && (
          <div role="alert" className="space-y-4 py-2 text-sm">
            <p>This code expired.</p>
            <Button onClick={onNewCode} loading={isCreatingCode}>
              Get a new code
            </Button>
          </div>
        )}

        {!connected && !expired && (
          <ol className="space-y-5 py-2 text-sm">
            <Step number={1} title="Open WhatsApp">
              {/* On the phone itself there is nothing to scan with. */}
              <div className="hidden space-y-2 sm:block">
                <p>Scan with your phone camera.</p>
                {/* White in both themes, so cameras can read it. */}
                <div className="w-fit rounded-xl border bg-white p-3">
                  <QRCodeSVG value={linkCode.whatsapp_url} size={160} level="M" title="WhatsApp link code" />
                </div>
              </div>
              <Button size="sm" variant="secondary" className="border-border border" asChild>
                <a href={linkCode.whatsapp_url} target="_blank" rel="noopener noreferrer">
                  <span className="sm:hidden">Open WhatsApp</span>
                  <span className="hidden sm:inline">Or open WhatsApp on this device</span>
                </a>
              </Button>
            </Step>
            <Step number={2} title="Send the ready message">
              <p>
                No message there? Send <b className="whitespace-nowrap select-all">{linkCode.message}</b> to{' '}
                <span className="whitespace-nowrap select-all">{linkCode.whatsapp_number}</span>.
              </p>
              <p className="text-muted-foreground tabular-nums">
                Code expires in {formatExpiry(secondsLeft)}
              </p>
            </Step>
          </ol>
        )}

        <ConnectStatus state={connected ? 'connected' : waiting} />

        <DialogFooter>
          <DialogClose asChild>
            <Button variant={connected ? 'default' : 'ghost'}>{connected ? 'Done' : 'Close'}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
