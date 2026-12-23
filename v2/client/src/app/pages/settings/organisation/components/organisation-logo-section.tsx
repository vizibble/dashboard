import { useState } from 'react';

import { FormSection } from '@/app/shared/components/layout/form-view';
import { ImageUpload } from '@/app/shared/components/media/image-upload';
import { buildPath, routes } from '@vizibble/shared/routes';

type OrganisationLogoSectionProps = {
  organisationId: string;
  logo: string | null;
  canEdit: boolean;
};

/** The organisation logo is shared by report and alert emails. */
export function OrganisationLogoSection({
  organisationId,
  logo: initialLogo,
  canEdit,
}: OrganisationLogoSectionProps) {
  const [logo, setLogo] = useState(initialLogo);

  return (
    <FormSection title="Organisation logo" columns={2}>
      <div className="flex flex-col gap-2">
        <ImageUpload
          label="organisation logo"
          description="Used in email reports and alerts. Drag and zoom to crop."
          imageUrl={logo}
          uploadPath={buildPath(routes.media.organisationLogo, { organisationId })}
          aspect={1}
          disabled={!canEdit}
          onUploaded={({ url }) => setLogo(url)}
        />
        {!canEdit && (
          <p className="text-muted-foreground text-xs">Only owners and admins can change the logo.</p>
        )}
      </div>
    </FormSection>
  );
}
