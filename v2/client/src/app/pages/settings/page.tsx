import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { SettingsForm } from '@/app/pages/settings/components/settings-form';
import { useFetchSettings } from '@/app/pages/settings/shared/hooks/use-settings-queries';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { Skeleton } from '@/app/shared/components/ui/skeleton';

export function OrganisationSettingsPage() {
  const { organisation } = useOrganisationContext();

  const { data: settings, isPending, isError } = useFetchSettings(organisation.id);

  return (
    <PageContainer size="normal">
      <PageHeader title="Settings" description="Preferences that apply to your whole organisation." />

      {/* Three exclusive states (loading, error, form) read most clearly as one chain. */}
      {/* eslint-disable-next-line no-nested-ternary */}
      {isPending ? (
        <Skeleton className="h-40 w-full rounded-lg" />
      ) : isError ? (
        <p className="text-destructive text-sm">Couldn&apos;t load your settings. Try again.</p>
      ) : (
        <SettingsForm settings={settings} />
      )}
    </PageContainer>
  );
}
