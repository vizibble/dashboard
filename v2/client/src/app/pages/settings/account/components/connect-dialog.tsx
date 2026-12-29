import { ArrowSquareOutIcon, CheckIcon, CopyIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import type { AiProvider } from '@/app/pages/settings/account/components/ai-providers';
import { ConnectStatus, Step } from '@/app/pages/settings/account/components/connect-steps';
import { useIntegrations } from '@/app/pages/settings/account/hooks/use-integration-queries';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { toast } from '@/app/shared/hooks/use-toast';

type ConnectDialogProps = {
  provider: AiProvider;
  mcpUrl: string;
  /** Apps already connected when this opened, so a new one can be noticed. */
  connectedIds: string[];
  onClose: () => void;
};

/** Adds Vizibble to one assistant, and says so by itself once the assistant has connected. */
export function ConnectDialog({ provider, mcpUrl, connectedIds, onClose }: ConnectDialogProps) {
  const [before] = useState(() => new Set(connectedIds));

  const [started, setStarted] = useState(false);

  const { data } = useIntegrations(started);

  const connected = data?.ai_clients.find((client) => !before.has(client.client_id));

  const waiting = started ? 'waiting' : 'idle';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 pr-8">
            <provider.logo className="shrink-0" />
            {connected ? `${connected.name} is connected` : `Connect ${provider.name}`}
          </DialogTitle>
        </DialogHeader>

        {!connected && (
          <>
            {provider.note && (
              <p className="bg-tint-amber text-tint-amber-foreground rounded-lg px-4 py-2 text-sm">
                {provider.note}
              </p>
            )}
            <ol className="space-y-5 py-2 text-sm">
              <Step number={1} title="Copy your link">
                <CopyLink url={mcpUrl} onCopied={() => setStarted(true)} />
              </Step>
              <Step number={2} title={provider.url ? `Add it in ${provider.name}` : 'Add it in your app'}>
                <p>{provider.add}</p>
                {provider.url && (
                  <Button size="sm" variant="secondary" className="border-border border" asChild>
                    <a
                      href={provider.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setStarted(true)}
                    >
                      Open {provider.name} <ArrowSquareOutIcon aria-hidden="true" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </Button>
                )}
              </Step>
              <Step number={3} title="Allow access">
                <p>Vizibble opens. Choose what the assistant may do, then come back here.</p>
              </Step>
            </ol>
          </>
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

function CopyLink({ url, onCopied }: { url: string; onCopied: () => void }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      onCopied();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ variant: 'destructive', title: "Couldn't copy. Select the link and copy it yourself." });
    }
  };

  return (
    <div className="bg-muted flex items-center gap-3 rounded-lg py-2 pr-2 pl-4">
      <span className="min-w-0 flex-1 break-all select-all">{url}</span>
      <Button size="sm" className="shrink-0" onClick={() => void copy()}>
        {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  );
}
