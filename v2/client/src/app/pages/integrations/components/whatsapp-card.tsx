import { ClockIcon, PlusIcon, XIcon } from '@phosphor-icons/react';
import type { WhatsappConnection, WhatsappLinkCode } from '@vizibble/shared/integrations';
import { QRCodeSVG } from 'qrcode.react';

import { WhatsAppLogo } from '@/app/pages/integrations/shared/components/icons';
import { useWhatsappLinking } from '@/app/pages/integrations/shared/hooks/use-whatsapp-linking';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { Badge } from '@/app/shared/components/ui/badge';
import { Button } from '@/app/shared/components/ui/button';
import { Card, CardContent } from '@/app/shared/components/ui/card';

type WhatsappCardProps = {
  whatsappNumber: string | null;
  connections: WhatsappConnection[];
  linkCode: WhatsappLinkCode | null;
  onLinkCode: (code: WhatsappLinkCode | null) => void;
};

function formatExpiry(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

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

  const isConnecting = Boolean(linkCode && !expired);

  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-6 px-4 py-6 sm:px-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10">
              <WhatsAppLogo className="size-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold">WhatsApp Assistant</h2>
                {connections.length > 0 && (
                  <Badge variant="success" className="text-[10px]">
                    Active
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground text-xs">
                Check production stats, machine status, and alerts directly from WhatsApp.
              </p>
            </div>
          </div>

          {!isConnecting && whatsappNumber && (
            <Button
              size="sm"
              onClick={startLinking}
              loading={isCreatingCode}
              variant={connections.length > 0 ? 'outline' : 'default'}
              className="gap-1.5"
            >
              <PlusIcon className="size-3.5" />
              {connections.length > 0 ? 'Add phone' : 'Connect phone'}
            </Button>
          )}
        </div>

        {/* Not Configured Banner */}
        {!whatsappNumber && (
          <div className="rounded-lg border border-dashed py-6 text-center">
            <p className="text-muted-foreground text-xs">
              WhatsApp service is not enabled for your organization yet. Contact support to turn it on.
            </p>
          </div>
        )}

        {/* Active QR Code Linking Flow */}
        {isConnecting && linkCode && (
          <div className="border-primary/20 bg-muted/30 relative rounded-xl border p-5">
            <button
              type="button"
              onClick={cancelLinking}
              aria-label="Cancel linking"
              className="text-muted-foreground hover:text-foreground absolute top-4 right-4 rounded-md p-1 transition-colors"
            >
              <XIcon className="size-4" />
            </button>

            <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
              <div className="shrink-0 rounded-xl border bg-white p-3 shadow-xs">
                <QRCodeSVG value={linkCode.whatsapp_url} size={140} level="M" includeMargin={false} />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2 sm:justify-start">
                  <span className="text-sm font-semibold">Scan with your phone camera</span>
                  <div className="bg-background flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium">
                    <ClockIcon className="text-muted-foreground size-3" />
                    <span>{formatExpiry(secondsLeft)}</span>
                  </div>
                </div>

                <p className="text-muted-foreground max-w-sm text-xs leading-relaxed">
                  Point your camera at this QR code. It will open WhatsApp with a ready message. Simply tap{' '}
                  <b>Send</b> to connect.
                </p>

                <div className="pt-1">
                  <a
                    href={linkCode.whatsapp_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                  >
                    Opening on this computer instead? Click here to launch WhatsApp Web
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Expired Notice */}
        {expired && (
          <div className="flex items-center justify-between rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-2.5">
            <span className="text-xs font-medium text-amber-900 dark:text-amber-200">
              The QR code expired.
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={startLinking}
              loading={isCreatingCode}
              className="h-7 text-xs"
            >
              Get New QR Code
            </Button>
          </div>
        )}

        {/* Connected Numbers List */}
        {connections.length > 0 && (
          <div className="space-y-2 border-t pt-1">
            <span className="text-muted-foreground block text-[11px] font-medium tracking-wider uppercase">
              Connected Numbers
            </span>
            <div className="bg-background divide-y rounded-lg border">
              {connections.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="size-2 rounded-full bg-emerald-500" />
                    <span className="font-mono font-medium">{c.phone}</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-destructive h-7 text-xs"
                    onClick={() => requestUnlink(c)}
                  >
                    Disconnect
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={pendingUnlink !== null}
        onClose={cancelUnlink}
        onConfirm={confirmUnlink}
        title="Disconnect WhatsApp?"
        description={`${pendingUnlink?.phone ?? 'This number'} will no longer receive alerts or responses from your factory assistant.`}
        confirmLabel="Disconnect"
        destructive
        isPending={isUnlinking}
      />
    </Card>
  );
}
