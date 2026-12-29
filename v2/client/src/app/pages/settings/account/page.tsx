import { DeleteAccountSection } from '@/app/pages/settings/account/components/delete-account-section';
import { IntegrationsSection } from '@/app/pages/settings/account/components/integrations-section';
import { ProfileSection } from '@/app/pages/settings/account/components/profile-section';
import { PageHeader } from '@/app/shared/components/layout/page-header';

/** Everything that belongs to the signed-in person: their photo and their connected assistants. */
export function AccountPage() {
  return (
    <>
      <PageHeader title="My account" />
      <ProfileSection />
      <IntegrationsSection />
      <DeleteAccountSection />
    </>
  );
}
