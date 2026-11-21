import { PlugsConnectedIcon } from '@phosphor-icons/react';

import { AiClientsCard } from '@/app/pages/integrations/components/ai-clients-card';
import { WhatsappCard } from '@/app/pages/integrations/components/whatsapp-card';
import { useIntegrationsOverview } from '@/app/pages/integrations/shared/hooks/use-integrations-overview';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorPanel } from '@/app/shared/components/states/error-panel';
import { Skeleton } from '@/app/shared/components/ui/skeleton';

/** Displays the integrations overview and its available connection options. */
export function IntegrationsPage() {
  return (
    <PageContainer size="narrow">
      <PageHeader
        title="Integrations"
        description="Connect your favorite tools and chat with your data anywhere."
      />
      <IntegrationsContent />
    </PageContainer>
  );
}

function IntegrationsContent() {
  const { query, linkCode, setLinkCode } = useIntegrationsOverview();

  const { data, isPending, isError, refetch } = query;

  if (isPending) {
    return (
      <div className="space-y-8">
        <IntegrationSkeleton lines={3} />
        <IntegrationSkeleton lines={2} />
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorPanel
        title="Could not load integrations"
        message="Please check your internet connection and try again."
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data.enabled || !data.mcp_url) {
    return (
      <EmptyState
        icon={PlugsConnectedIcon}
        title="Integrations are turned off"
        description="Integrations are currently disabled for your team. Ask an admin to enable them."
      />
    );
  }

  return (
    <div className="space-y-8">
      <AiClientsCard mcpUrl={data.mcp_url} clients={data.ai_clients} />
      <WhatsappCard
        whatsappNumber={data.whatsapp_number}
        connections={data.whatsapp}
        linkCode={linkCode}
        onLinkCode={setLinkCode}
      />
    </div>
  );
}

function IntegrationSkeleton({ lines }: { lines: number }) {
  return (
    <div className="bg-card space-y-5 rounded-xl border p-6 shadow-xs">
      <div className="flex items-center gap-3">
        <Skeleton className="size-11 rounded-xl" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-48" />
        </div>
      </div>
      <Skeleton className="h-3 w-full max-w-md" />
      {Array.from({ length: lines }).map((_, i) => (
        // eslint-disable-next-line react/no-array-index-key
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}
