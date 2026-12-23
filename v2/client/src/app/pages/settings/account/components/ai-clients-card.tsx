import { CheckIcon, CopyIcon } from '@phosphor-icons/react';
import type { AiClientConnection } from '@vizibble/shared/integrations';
import { useState } from 'react';

import {
  AI_PROVIDERS,
  ConnectDialog,
  type AiProvider,
} from '@/app/pages/settings/account/components/connect-dialog';
import { ConnectionRow } from '@/app/pages/settings/account/components/connection-row';
import { AiAssistantLogo } from '@/app/pages/settings/account/components/icons';
import { useAiClients } from '@/app/pages/settings/account/hooks/use-ai-clients';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { FormSection } from '@/app/shared/components/layout/form-view';
import { Button } from '@/app/shared/components/ui/button';
import { formatDate } from '@/app/shared/utils/time/format-date';

/** The assistant an app belongs to, by name: "Claude" and "Claude Desktop" are both Claude. */
function providerOf(client: AiClientConnection) {
  return AI_PROVIDERS.find((item) => client.name.toLowerCase().includes(item.keyword));
}

type AiClientsCardProps = {
  mcpUrl: string;
  clients: AiClientConnection[];
};

/** Assistants already connected, then the ones that can be. */
export function AiClientsCard({ mcpUrl, clients }: AiClientsCardProps) {
  const [provider, setProvider] = useState<AiProvider | null>(null);

  const {
    copied,
    copyUrl,
    pending,
    requestDisconnect,
    cancelDisconnect,
    confirmDisconnect,
    isDisconnecting,
  } = useAiClients(mcpUrl);

  const connected = new Set(clients.map(providerOf));

  const available = AI_PROVIDERS.filter((item) => !connected.has(item));

  return (
    <FormSection
      title="AI assistants"
      description="They only see what your account can see."
      columns={1}
      actions={
        <Button size="sm" variant="ghost" onClick={() => void copyUrl()}>
          {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy link'}
        </Button>
      }
    >
      <ul className="divide-y">
        {clients.map((client) => {
          const Logo = providerOf(client)?.logo ?? AiAssistantLogo;

          return (
            <ConnectionRow
              key={client.client_id}
              icon={<Logo />}
              name={client.name}
              detail={client.connected_at ? `Connected ${formatDate(client.connected_at)}` : 'Connected'}
              action={
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Disconnect ${client.name}`}
                  onClick={() => requestDisconnect(client)}
                >
                  Disconnect
                </Button>
              }
            />
          );
        })}
        {available.map((item) => (
          <ConnectionRow
            key={item.name}
            icon={<item.logo />}
            name={item.name}
            action={
              <Button
                size="sm"
                variant="outline"
                aria-label={`Connect ${item.name}`}
                onClick={() => setProvider(item)}
              >
                Connect
              </Button>
            }
          />
        ))}
      </ul>

      <ConfirmDialog
        open={pending !== null}
        onClose={cancelDisconnect}
        onConfirm={confirmDisconnect}
        title={`Disconnect ${pending?.name ?? 'this app'}?`}
        description="It can no longer read your Vizibble data. You can connect it again at any time."
        confirmLabel="Disconnect"
        destructive
        isPending={isDisconnecting}
      />
      <ConnectDialog provider={provider} mcpUrl={mcpUrl} onClose={() => setProvider(null)} />
    </FormSection>
  );
}
