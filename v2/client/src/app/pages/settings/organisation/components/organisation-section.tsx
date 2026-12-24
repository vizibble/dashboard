import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { useLogoMutations } from '@/app/pages/settings/shared/hooks/use-settings-mutations';
import { useFetchSettings } from '@/app/pages/settings/shared/hooks/use-settings-queries';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { ImageUpload } from '@/app/shared/components/media/image-upload';
import { ErrorPanel } from '@/app/shared/components/states/error-panel';
import { Skeleton } from '@/app/shared/components/ui/skeleton';
import { buildPath, routes } from '@vizibble/shared/routes';

/** The organisation's name and logo. */
export function OrganisationSection() {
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
      <FormSection title={organisation.name} columns={1}>
        <LogoUpload
          key={organisation.id}
          organisationId={organisation.id}
          logo={settings.logo}
          canEdit={can({ settings: ['update'] })}
        />
      </FormSection>
    </FormView>
  );
}

type LogoUploadProps = {
  organisationId: string;
  logo: string | null;
  canEdit: boolean;
};

/** The logo is shared by report and alert emails. */
function LogoUpload({ organisationId, logo, canEdit }: LogoUploadProps) {
  const { reload, remove } = useLogoMutations(organisationId);

  return (
    <ImageUpload
      label="organisation logo"
      description={
        canEdit ? 'Used in report and alert emails' : 'Only owners and managers can change the logo.'
      }
      imageUrl={logo}
      uploadPath={buildPath(routes.media.organisationLogo, { organisationId })}
      variant="logo"
      disabled={!canEdit}
      onUploaded={reload}
      onRemove={remove}
    />
  );
}
