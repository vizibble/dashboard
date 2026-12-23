import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { OrganisationLogoSection } from '@/app/pages/settings/organisation/components/organisation-logo-section';
import { useFetchSettings } from '@/app/pages/settings/shared/hooks/use-settings-queries';
import { FormView } from '@/app/shared/components/layout/form-view';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { ErrorPanel } from '@/app/shared/components/states/error-panel';
import { Skeleton } from '@/app/shared/components/ui/skeleton';

export function OrganisationSettingsPage() {
  return (
    <>
      <PageHeader title="Organisation" description="Your logo." />
      <LogoCard />
    </>
  );
}

function LogoCard() {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const { data: settings, isPending, isError, refetch } = useFetchSettings(organisation.id);

  if (isPending) {
    return <Skeleton className="h-40 w-full rounded-[1.25rem]" />;
  }
  if (isError) {
    return (
      <ErrorPanel
        title="Could not load settings"
        message="Please check your internet connection and try again."
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <FormView>
      <OrganisationLogoSection
        key={organisation.id}
        organisationId={organisation.id}
        logo={settings.logo}
        canEdit={can({ settings: ['update'] })}
      />
    </FormView>
  );
}
