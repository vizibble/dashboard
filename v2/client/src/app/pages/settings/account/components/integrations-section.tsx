import { AiClientsCard } from '@/app/pages/settings/account/components/ai-clients-card';
import { WhatsappCard } from '@/app/pages/settings/account/components/whatsapp-card';
import { useIntegrationsOverview } from '@/app/pages/settings/account/hooks/use-integrations-overview';
import { FormView } from '@/app/shared/components/layout/form-view';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorPanel } from '@/app/shared/components/states/error-panel';
import { Skeleton } from '@/app/shared/components/ui/skeleton';

/** The person's own AI assistant and WhatsApp connections. */
export function IntegrationsSection() {
  const { query, linkCode, setLinkCode } = useIntegrationsOverview();

  const { data, isPending, isError, refetch } = query;

  if (isPending) {
    return <Skeleton className="h-96 w-full rounded-[1.25rem]" />;
  }

  if (isError) {
    return (
      <ErrorPanel
        title="Could not load AI assistants and WhatsApp"
        message="Please check your internet connection and try again."
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data.enabled || !data.mcp_url) {
    return (
      <EmptyState
        title="AI assistants and WhatsApp are turned off"
        description="Not available for your organisation yet."
      />
    );
  }

  return (
    <FormView>
      <AiClientsCard mcpUrl={data.mcp_url} clients={data.ai_clients} />
      <WhatsappCard
        whatsappNumber={data.whatsapp_number}
        connections={data.whatsapp}
        linkCode={linkCode}
        onLinkCode={setLinkCode}
      />
    </FormView>
  );
}
