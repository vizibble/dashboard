import { ChatCircleDotsIcon, ClockIcon, LinkIcon, WhatsappLogoIcon } from '@phosphor-icons/react';
import type { WhatsappConnection, WhatsappLinkCode } from '@vizibble/shared/integrations';

import { WhatsAppLogo } from '@/app/pages/integrations/components/icons';
import { useWhatsappLinking } from '@/app/pages/integrations/shared/hooks/use-whatsapp-linking';
import { ConfirmDialog } from '@/app/shared/components/confirm-dialog';
import { Badge } from '@/app/shared/components/ui/badge';
import { Button } from '@/app/shared/components/ui/button';
import { Card, CardContent } from '@/app/shared/components/ui/card';
import { pluralise } from '@/app/shared/utils/pluralise';

type WhatsappCardProps = {
  whatsappNumber: string | null;
  connections: WhatsappConnection[];
  linkCode: WhatsappLinkCode | null;
  onLinkCode: (code: WhatsappLinkCode | null) => void;
};

type LinkSectionProps = {
  whatsappNumber: string | null;
  hasConnections: boolean;
  linkCode: WhatsappLinkCode | null;
  organisationName: string;
  expired: boolean;
  secondsLeft: number;
  isCreatingCode: boolean;
  onStart: () => void;
  onCancel: () => void;
};

function formatExpiry(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function LinkSection({
  whatsappNumber,
  hasConnections,
  linkCode,
  organisationName,
  expired,
  secondsLeft,
  isCreatingCode,
  onStart,
  onCancel,
}: LinkSectionProps) {
  if (!whatsappNumber) {
    return (
      <div className="rounded-xl border border-dashed py-8 text-center">
        <ChatCircleDotsIcon
          className="text-muted-foreground mx-auto size-5"
          weight="duotone"
          aria-hidden="true"
        />
        <p className="text-muted-foreground mt-2 text-xs">
          WhatsApp is not set up for your organization yet.
        </p>
      </div>
    );
  }

  if (linkCode && !expired) {
    return (
      <section
        aria-labelledby="whatsapp-link-heading"
        aria-live="polite"
        className="border-primary/20 bg-accent/30 dark:bg-accent/15 space-y-4 rounded-xl border p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 id="whatsapp-link-heading" className="text-sm font-medium">
              Send this code on WhatsApp
            </h3>
            <p className="text-muted-foreground text-xs">
              Message Vera from the phone number you want to use.
            </p>
          </div>
          <div className="bg-background flex items-center gap-1.5 rounded-full border px-2.5 py-1">
            <ClockIcon className="text-primary size-3" weight="bold" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold tabular-nums">
              {formatExpiry(secondsLeft)}
            </span>
          </div>
        </div>

        <div className="bg-background space-y-3 rounded-xl border p-4">
          <div>
            <p className="text-muted-foreground text-[10px] font-medium tracking-widest uppercase">Send to</p>
            <p className="font-mono text-sm font-semibold">{linkCode.whatsapp_number}</p>
          </div>
          <div className="bg-primary/5 dark:bg-primary/10 border-primary/15 rounded-lg border py-3 text-center">
            <p className="font-mono text-base font-bold tracking-[0.2em]">{linkCode.message}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild size="sm">
            <a href={linkCode.whatsapp_url} target="_blank" rel="noopener noreferrer">
              <WhatsappLogoIcon className="size-4" aria-hidden="true" />
              Open WhatsApp
            </a>
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-3">
      {expired && (
        <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-2 text-xs" role="status">
          That code expired. Click below to get a fresh one.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onStart} loading={isCreatingCode}>
          <LinkIcon className="size-4" aria-hidden="true" />
          {hasConnections ? 'Connect another phone' : 'Connect your WhatsApp'}
        </Button>
        <span className="text-muted-foreground text-xs">
          Vera answers questions about <span className="text-foreground font-medium">{organisationName}</span>
          .
        </span>
      </div>
    </div>
  );
}

function LinkedNumbers({
  connections,
  onUnlink,
}: {
  connections: WhatsappConnection[];
  onUnlink: (c: WhatsappConnection) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Connected numbers</h3>
        <Badge variant="muted" className="tabular-nums">
          {pluralise(connections.length, 'number')}
        </Badge>
      </div>

      {connections.length === 0 ? (
        <div className="rounded-xl border border-dashed py-8 text-center">
          <ChatCircleDotsIcon
            className="text-muted-foreground mx-auto size-5"
            weight="duotone"
            aria-hidden="true"
          />
          <p className="text-muted-foreground mt-2 text-xs">No phone numbers connected yet</p>
        </div>
      ) : (
        <ul className="divide-y rounded-xl border">
          {connections.map((c) => (
            <li
              key={c.id}
              className="hover:bg-muted/30 flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-(--motion-fast)"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
                  <WhatsappLogoIcon
                    className="size-3.5 text-emerald-600 dark:text-emerald-400"
                    weight="fill"
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-medium">{c.phone}</p>
                  <p className="text-muted-foreground text-xs">
                    {c.organisation_name ?? 'Main team'} · Added{' '}
                    {c.linked_at.toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onUnlink(c)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Displays WhatsApp linking and connected phone numbers. */
export function WhatsappCard({ whatsappNumber, connections, linkCode, onLinkCode }: WhatsappCardProps) {
  const {
    organisation,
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
    <Card className="overflow-hidden">
      <div className="flex items-center gap-4 p-6 pb-0">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10">
          <WhatsAppLogo className="size-7" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">WhatsApp</h2>
            <Badge variant="secondary" className="text-[10px] font-medium">
              Vera
            </Badge>
          </div>
          <p className="text-muted-foreground text-sm">
            Chat with Vera on your phone to check devices, trends, and alerts
          </p>
        </div>
      </div>

      <CardContent className="space-y-6 pt-6">
        <LinkSection
          whatsappNumber={whatsappNumber}
          hasConnections={connections.length > 0}
          linkCode={linkCode}
          organisationName={organisation.name}
          expired={expired}
          secondsLeft={secondsLeft}
          isCreatingCode={isCreatingCode}
          onStart={startLinking}
          onCancel={cancelLinking}
        />

        <LinkedNumbers connections={connections} onUnlink={requestUnlink} />
      </CardContent>

      <ConfirmDialog
        open={pendingUnlink !== null}
        onClose={cancelUnlink}
        onConfirm={confirmUnlink}
        title={`Disconnect ${pendingUnlink?.phone ?? 'this number'}?`}
        description="This number will no longer be able to message Vera. You can reconnect it anytime."
        confirmLabel="Disconnect"
        destructive
        isPending={isUnlinking}
      />
    </Card>
  );
}
