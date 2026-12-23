import { CheckIcon, CopyIcon, ShieldCheckIcon } from '@phosphor-icons/react';
import type { AiClientConnection } from '@vizibble/shared/integrations';
import { useState } from 'react';

import { ConnectDialog, type ConnectProvider } from '@/app/pages/integrations/components/connect-dialog';
import {
  AiAssistantLogo,
  ChatGptLogo,
  ClaudeLogo,
  GeminiLogo,
} from '@/app/pages/integrations/shared/components/icons';
import { useAiClients } from '@/app/pages/integrations/shared/hooks/use-ai-clients';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { Badge } from '@/app/shared/components/ui/badge';
import { Button } from '@/app/shared/components/ui/button';
import { Card, CardContent } from '@/app/shared/components/ui/card';

type AiClientsCardProps = {
  mcpUrl: string;
  clients: AiClientConnection[];
};

export function AiClientsCard({ mcpUrl, clients }: AiClientsCardProps) {
  const [selectedProvider, setSelectedProvider] = useState<ConnectProvider | null>(null);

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
    <>
      <Card className="overflow-hidden">
        <CardContent className="space-y-6 px-4 py-6 sm:px-6">
          {/* Header */}
          <div className="flex items-center gap-3.5">
            <div className="bg-primary/10 flex size-11 shrink-0 items-center justify-center rounded-xl">
              <AiAssistantLogo className="text-primary size-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold">AI Assistants</h2>
                {clients.length > 0 && (
                  <Badge variant="secondary" className="text-[10px]">
                    {clients.length} Connected
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground text-xs">
                Ask questions about your machines, lines, and alerts using ChatGPT, Claude, or Google Gemini.
              </p>
            </div>
          </div>

          {/* 3 AI Cards */}
          <div className="grid gap-3 sm:grid-cols-3">
            {/* ChatGPT */}
            <div className="bg-muted/20 hover:bg-muted/40 flex flex-col justify-between rounded-xl border p-4 transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <ChatGptLogo className="size-6" />
                  <Badge variant="outline" className="text-[10px]">
                    Web & Phone
                  </Badge>
                </div>
                <h3 className="text-sm font-semibold">ChatGPT</h3>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Ask ChatGPT about factory production, machine downtime, and status.
                </p>
              </div>
              <div className="pt-4">
                <Button
                  size="sm"
                  variant="default"
                  className="w-full text-xs"
                  onClick={() => setSelectedProvider('chatgpt')}
                >
                  Connect ChatGPT
                </Button>
              </div>
            </div>

            {/* Claude */}
            <div className="bg-muted/20 hover:bg-muted/40 flex flex-col justify-between rounded-xl border p-4 transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <ClaudeLogo className="size-6" />
                  <Badge variant="outline" className="text-[10px]">
                    Web & Computer
                  </Badge>
                </div>
                <h3 className="text-sm font-semibold">Claude</h3>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Generate factory summaries and compare production lines with Claude.
                </p>
              </div>
              <div className="pt-4">
                <Button
                  size="sm"
                  variant="default"
                  className="w-full text-xs"
                  onClick={() => setSelectedProvider('claude')}
                >
                  Connect Claude
                </Button>
              </div>
            </div>

            {/* Google Gemini */}
            <div className="bg-muted/20 hover:bg-muted/40 flex flex-col justify-between rounded-xl border p-4 transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <GeminiLogo className="size-6" />
                  <Badge variant="outline" className="text-[10px]">
                    Web & Phone
                  </Badge>
                </div>
                <h3 className="text-sm font-semibold">Google Gemini</h3>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Talk to Gemini from your browser or Google apps to monitor your plant.
                </p>
              </div>
              <div className="pt-4">
                <Button
                  size="sm"
                  variant="default"
                  className="w-full text-xs"
                  onClick={() => setSelectedProvider('gemini')}
                >
                  Connect Gemini
                </Button>
              </div>
            </div>
          </div>

          {/* Minimal Server Link Bar */}
          <div className="bg-background flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs">
            <div className="text-muted-foreground flex min-w-0 items-center gap-2">
              <ShieldCheckIcon className="size-4 shrink-0 text-emerald-600" />
              <span className="truncate">
                Safe and private. Assistants can only view data your account has permission to see.
              </span>
            </div>

            <div className="flex max-w-full min-w-0 items-center gap-2">
              <span className="text-muted-foreground shrink-0 text-[11px]">Factory Link:</span>
              <code className="bg-muted min-w-0 flex-1 truncate rounded px-2 py-0.5 font-mono text-[11px]">
                {mcpUrl}
              </code>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 shrink-0 px-2 text-xs"
                onClick={() => void copyUrl()}
              >
                {copied ? <CheckIcon className="size-3 text-emerald-600" /> : <CopyIcon className="size-3" />}
                {copied ? 'Copied' : 'Copy Link'}
              </Button>
            </div>
          </div>

          {/* Connected AI Apps List */}
          {clients.length > 0 && (
            <div className="space-y-2 border-t pt-1">
              <span className="text-muted-foreground block text-[11px] font-medium tracking-wider uppercase">
                Connected AI Apps
              </span>
              <div className="bg-background divide-y rounded-lg border">
                {clients.map((client) => (
                  <div key={client.client_id} className="flex items-center justify-between p-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="size-2 rounded-full bg-emerald-500" />
                      <span className="font-medium">{client.name}</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:text-destructive h-7 text-xs"
                      onClick={() => requestDisconnect(client)}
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
          open={pending !== null}
          onClose={cancelDisconnect}
          onConfirm={confirmDisconnect}
          title={`Disconnect ${pending?.name ?? 'this app'}?`}
          description="This assistant will stop receiving updates from your factory. You can reconnect it at any time."
          confirmLabel="Disconnect"
          destructive
          isPending={isDisconnecting}
        />
      </Card>

      <ConnectDialog provider={selectedProvider} mcpUrl={mcpUrl} onClose={() => setSelectedProvider(null)} />
    </>
  );
}
