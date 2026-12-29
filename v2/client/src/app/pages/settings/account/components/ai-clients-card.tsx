import type { AiClientConnection } from '@vizibble/shared/integrations';
import { useState } from 'react';

import {
  AI_PROVIDERS,
  OTHER_APP,
  providerOf,
  type AiProvider,
} from '@/app/pages/settings/account/components/ai-providers';
import { ConnectDialog } from '@/app/pages/settings/account/components/connect-dialog';
import { ConnectionRow } from '@/app/pages/settings/account/components/connection-row';
import { AiAssistantLogo } from '@/app/pages/settings/account/components/icons';
import { useAiClients } from '@/app/pages/settings/account/hooks/use-ai-clients';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { FormSection } from '@/app/shared/components/layout/form-view';
import { Button } from '@/app/shared/components/ui/button';
import { formatDate } from '@/app/shared/utils/time/format-date';

/** What the person allowed when connecting, and when. */
function accessText({ scopes, connected_at }: AiClientConnection) {
  const access = scopes.includes('vizibble:write') ? 'Can view and make changes' : 'Can view only';

  return connected_at ? `${access} · Connected ${formatDate(connected_at)}` : access;
}

type AiClientsCardProps = {
  mcpUrl: string;
  clients: AiClientConnection[];
};

/** Assistants already connected, then the ones that can be. */
export function AiClientsCard({ mcpUrl, clients }: AiClientsCardProps) {
  const [provider, setProvider] = useState<AiProvider | null>(null);

  const { pending, requestDisconnect, cancelDisconnect, confirmDisconnect, isDisconnecting } = useAiClients();

  const connected = new Set(clients.map((client) => providerOf(client.name)));

  const available = [...AI_PROVIDERS.filter((item) => !connected.has(item)), OTHER_APP];

  return (
    <FormSection title="AI assistants" description="They only see what your account can see." columns={1}>
      <ul className="divide-y">
        {clients.map((client) => {
          const Logo = providerOf(client.name)?.logo ?? AiAssistantLogo;

          return (
            <ConnectionRow
              key={client.client_id}
              icon={<Logo />}
              name={client.name}
              detail={accessText(client)}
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
        description="It can no longer use your Vizibble data. You can connect it again at any time."
        confirmLabel="Disconnect"
        destructive
        isPending={isDisconnecting}
      />
      {provider && (
        <ConnectDialog
          provider={provider}
          mcpUrl={mcpUrl}
          connectedIds={clients.map((client) => client.client_id)}
          onClose={() => setProvider(null)}
        />
      )}
    </FormSection>
  );
}
