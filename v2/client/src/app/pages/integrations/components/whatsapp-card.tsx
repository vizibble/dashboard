import {
  ChatCircleDotsIcon,
  ClockIcon,
  LinkIcon,
  ShieldCheckIcon,
  WhatsappLogoIcon,
} from '@phosphor-icons/react';
import type { WhatsappConnection, WhatsappLinkCode } from '@vizibble/shared/integrations';

import { useWhatsappLinking } from '@/app/pages/integrations/shared/hooks/use-whatsapp-linking';
import { ConfirmDialog } from '@/app/shared/components/confirm-dialog';
import { Button } from '@/app/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/shared/components/ui/card';
import { pluralise } from '@/app/shared/utils/pluralise';

type WhatsappCardProps = {
  whatsappNumber: string | null;
  connections: WhatsappConnection[];
  /** The code being shown, lifted so the page can poll for the new link. */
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
      <div className="flex items-start gap-3 rounded-lg border border-dashed p-4">
        <ChatCircleDotsIcon className="text-muted-foreground mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-medium">WhatsApp is unavailable</p>
          <p className="text-muted-foreground text-xs leading-relaxed">
            WhatsApp integration hasn&apos;t been configured for this deployment yet.
          </p>
        </div>
      </div>
    );
  }

  if (linkCode && !expired) {
    return (
      <section
        aria-labelledby="whatsapp-link-heading"
        aria-live="polite"
        className="space-y-4 rounded-lg border p-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 id="whatsapp-link-heading" className="text-sm font-medium">
              Complete your WhatsApp connection
            </h3>
            <p className="text-muted-foreground text-xs leading-relaxed">
              Send the message below from the WhatsApp number you want to link.
            </p>
          </div>

          <div className="bg-muted flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5">
            <ClockIcon className="text-muted-foreground size-3.5" aria-hidden="true" />
            <span className="font-mono text-xs tabular-nums">{formatExpiry(secondsLeft)}</span>
          </div>
        </div>

        <div className="bg-muted/40 space-y-2 rounded-lg border p-3">
          <p className="text-muted-foreground text-xs">Send this message to</p>
          <p className="text-sm font-medium">{linkCode.whatsapp_number}</p>
          <p className="bg-background rounded-md border px-3 py-3 text-center font-mono text-sm font-medium tracking-wide">
            {linkCode.message}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild>
            <a href={linkCode.whatsapp_url} target="_blank" rel="noopener noreferrer">
              <WhatsappLogoIcon className="size-4" aria-hidden="true" />
              Open WhatsApp
            </a>
          </Button>

          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>

        <p className="text-muted-foreground text-xs leading-relaxed">
          The code works once and expires when the timer ends. This page updates by itself when your number is
          linked. To disconnect later, send UNLINK to Vera or remove the number here.
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="whatsapp-connect-heading" className="space-y-3">
      <div className="space-y-1">
        <h3 id="whatsapp-connect-heading" className="text-sm font-medium">
          {hasConnections ? 'Connect another number' : 'Connect your WhatsApp number'}
        </h3>
        <p className="text-muted-foreground text-xs leading-relaxed">
          Create a one-time code, then send it to Vera from the number you want to use.
        </p>
      </div>

      {expired && (
        <p className="text-muted-foreground rounded-md border px-3 py-2 text-xs" role="status">
          That code has expired. Create a new one to continue.
        </p>
      )}

      <Button onClick={onStart} loading={isCreatingCode}>
        <LinkIcon className="size-4" aria-hidden="true" />
        {hasConnections ? 'Link another number' : 'Connect WhatsApp'}
      </Button>

      <div className="bg-muted/40 flex items-start gap-2.5 rounded-lg border p-3">
        <ShieldCheckIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p className="text-muted-foreground text-xs leading-relaxed">
          Vera answers about <span className="text-foreground font-medium">{organisationName}</span> by
          default. Ask about another organisation by name. Vera only sees what your role allows, and changes
          to your data always wait for your YES.
        </p>
      </div>
    </section>
  );
}

function LinkedNumbers({
  connections,
  onUnlink,
}: {
  connections: WhatsappConnection[];
  onUnlink: (connection: WhatsappConnection) => void;
}) {
  return (
    <section aria-labelledby="linked-numbers-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1">
          <h3 id="linked-numbers-heading" className="text-sm font-medium">
            Linked numbers
          </h3>
          <p className="text-muted-foreground text-xs">Numbers that can chat with Vera on your behalf.</p>
        </div>

        <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
          {pluralise(connections.length, 'number')}
        </span>
      </div>

      {connections.length === 0 ? (
        <div className="rounded-lg border border-dashed px-4 py-8 text-center">
          <ChatCircleDotsIcon className="text-muted-foreground mx-auto size-6" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium">No linked numbers</p>
          <p className="text-muted-foreground mt-1 text-xs">Numbers you link will appear here.</p>
        </div>
      ) : (
        <ul className="divide-y rounded-lg border">
          {connections.map((connection) => (
            <li key={connection.id} className="flex items-center justify-between gap-3 p-3.5">
              <div className="flex min-w-0 items-start gap-3">
                <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-md">
                  <WhatsappLogoIcon className="text-muted-foreground size-4" aria-hidden="true" />
                </div>

                <div className="min-w-0 space-y-1">
                  <p className="truncate font-mono text-sm font-medium">{connection.phone}</p>
                  <p className="text-muted-foreground truncate text-xs">
                    {connection.organisation_name ?? 'No default organisation'}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Linked{' '}
                    {connection.linked_at.toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => onUnlink(connection)}
              >
                Unlink
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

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
    <Card>
      <CardHeader className="gap-3">
        <div className="flex items-center gap-3">
          <div className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-lg">
            <ChatCircleDotsIcon className="size-5" aria-hidden="true" />
          </div>

          <div className="min-w-0 space-y-1">
            <CardTitle>WhatsApp</CardTitle>
            <CardDescription>Ask Vera from your phone</CardDescription>
          </div>
        </div>

        <p className="text-muted-foreground text-sm leading-relaxed">
          Message Vera, Vizibble&apos;s assistant, in plain language: check a device, compare lines or review
          trends. If your role allows it, Vera can also make changes, but only after you reply YES.
        </p>
      </CardHeader>

      <CardContent className="space-y-6">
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
        title="Unlink this number?"
        description={`${pendingUnlink?.phone ?? 'This number'} will immediately lose access to Vera. You can link it again at any time.`}
        confirmLabel="Unlink"
        destructive
        isPending={isUnlinking}
      />
    </Card>
  );
}
