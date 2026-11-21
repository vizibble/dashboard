import { CheckIcon, CopyIcon, RobotIcon, ShieldCheckIcon } from '@phosphor-icons/react';
import type { AiClientConnection } from '@vizibble/shared/integrations';

import { AiAssistantLogo, McpIcon } from '@/app/pages/integrations/components/icons';
import { useAiClients } from '@/app/pages/integrations/shared/hooks/use-ai-clients';
import { ConfirmDialog } from '@/app/shared/components/confirm-dialog';
import { Badge } from '@/app/shared/components/ui/badge';
import { Button } from '@/app/shared/components/ui/button';
import { Card, CardContent } from '@/app/shared/components/ui/card';
import { pluralise } from '@/app/shared/utils/pluralise';

type AiClientsCardProps = {
  mcpUrl: string;
  clients: AiClientConnection[];
};

function formatDate(date: Date | null) {
  if (!date) {
    return 'Unknown';
  }

  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** Displays the MCP connector address and connected AI applications. */
export function AiClientsCard({ mcpUrl, clients }: AiClientsCardProps) {
  const {
    copied,
    copyUrl,
    pending,
    requestDisconnect,
    cancelDisconnect,
    confirmDisconnect,
    isDisconnecting,
  } = useAiClients(mcpUrl);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-4 p-6 pb-0">
        <div className="bg-primary/10 flex size-12 shrink-0 items-center justify-center rounded-2xl">
          <AiAssistantLogo className="text-primary size-7" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">AI Assistants</h2>
            <Badge variant="secondary" className="text-[10px] font-medium">
              MCP
            </Badge>
          </div>
          <p className="text-muted-foreground text-sm">
            Ask questions and explore your data using Claude, Cursor, or ChatGPT
          </p>
        </div>
      </div>

      <CardContent className="space-y-6 pt-6">
        <div className="space-y-1.5">
          <span className="text-muted-foreground block text-xs font-medium">Connector address</span>
          <div className="bg-muted/40 flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2.5">
            <McpIcon className="text-muted-foreground shrink-0" />
            <code className="min-w-0 flex-1 truncate font-mono text-xs">{mcpUrl}</code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void copyUrl()}
              aria-label={copied ? 'Address copied' : 'Copy address'}
            >
              {copied ? (
                <CheckIcon className="size-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <CopyIcon className="size-3.5" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            How to connect
          </h3>

          <div className="grid gap-2">
            <Step n={1} text="Open integrations or settings in your AI app" />
            <Step n={2} text="Add a new custom connector and paste this address" />
            <Step n={3} text="Sign in to your account when prompted" />
          </div>

          <details className="group">
            <summary className="text-primary cursor-pointer text-xs font-medium hover:underline">
              Need config file settings?
            </summary>
            <pre className="bg-muted/40 mt-2 overflow-x-auto rounded-lg border p-3 font-mono text-[11px] leading-relaxed">
              {`{
  "mcpServers": {
    "vizibble": { "url": "${mcpUrl}" }
  }
}`}
            </pre>
          </details>
        </div>

        <div className="bg-accent/40 dark:bg-accent/20 flex items-center gap-2.5 rounded-lg px-3.5 py-2.5">
          <ShieldCheckIcon className="text-primary size-4 shrink-0" weight="duotone" aria-hidden="true" />
          <p className="text-accent-foreground/90 text-xs">
            Assistants can only see what you can see. They will always ask you before making any changes.
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Connected apps</h3>
            <Badge variant="muted" className="tabular-nums">
              {pluralise(clients.length, 'app')}
            </Badge>
          </div>

          {clients.length === 0 ? (
            <div className="rounded-xl border border-dashed py-8 text-center">
              <RobotIcon
                className="text-muted-foreground mx-auto size-5"
                weight="duotone"
                aria-hidden="true"
              />
              <p className="text-muted-foreground mt-2 text-xs">No apps connected yet</p>
            </div>
          ) : (
            <ul className="divide-y rounded-xl border">
              {clients.map((client) => {
                const write = client.scopes.includes('vizibble:write');

                return (
                  <li
                    key={client.client_id}
                    className="hover:bg-muted/30 flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-(--motion-fast)"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="bg-primary/10 flex size-8 shrink-0 items-center justify-center rounded-lg">
                        <RobotIcon className="text-primary size-3.5" weight="duotone" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium">{client.name}</p>
                          <Badge variant={write ? 'warning' : 'success'} className="text-[10px]">
                            {write ? 'Can edit' : 'View only'}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground text-xs">
                          Connected {formatDate(client.connected_at)}
                        </p>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => requestDisconnect(client)}>
                      Disconnect
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>

      <ConfirmDialog
        open={pending !== null}
        onClose={cancelDisconnect}
        onConfirm={confirmDisconnect}
        title={`Disconnect ${pending?.name ?? 'this app'}?`}
        description="This app will lose access immediately. You can reconnect it at any time."
        confirmLabel="Disconnect"
        destructive
        isPending={isDisconnecting}
      />
    </Card>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <div className="bg-card flex items-center gap-3 rounded-lg border px-3.5 py-2.5">
      <span className="bg-primary text-primary-foreground flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold">
        {n}
      </span>
      <p className="text-foreground/90 text-sm font-normal">{text}</p>
    </div>
  );
}
