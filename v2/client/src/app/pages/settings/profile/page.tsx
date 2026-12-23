import { ProfilePhotoSection } from '@/app/pages/settings/profile/components/profile-photo-section';
import { FormView } from '@/app/shared/components/layout/form-view';
import { PageHeader } from '@/app/shared/components/layout/page-header';

export function ProfileSettingsPage() {
  return (
    <>
      <PageHeader title="Profile" description="How you appear to others in your organisation." />
      <FormView>
        <ProfilePhotoSection />
      </FormView>
    </>
  );
}
