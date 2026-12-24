import { SignOutIcon } from '@phosphor-icons/react';

import { authClient, unwrap } from '@/app/pages/(auth)/client';
import { useSignOut } from '@/app/pages/settings/account/hooks/use-sign-out';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { ImageUpload } from '@/app/shared/components/media/image-upload';
import { Button } from '@/app/shared/components/ui/button';
import { routes } from '@vizibble/shared/routes';

async function removeProfilePhoto() {
  await unwrap(authClient.updateUser({ image: null }), "Couldn't remove your profile photo.");
}

/** Who is signed in, their photo, and signing out. */
export function ProfileSection() {
  const { data: session, refetch } = authClient.useSession();

  const { signOut, isSigningOut } = useSignOut();

  return (
    <FormView>
      <FormSection
        title={session?.user.name}
        description={session?.user.email}
        columns={1}
        actions={
          <Button
            size="sm"
            variant="outline"
            loading={isSigningOut}
            loadingText="Signing out…"
            onClick={signOut}
          >
            <SignOutIcon aria-hidden="true" /> Sign out
          </Button>
        }
      >
        <ImageUpload
          label="profile photo"
          description="JPEG, PNG or WebP"
          imageUrl={session?.user.image ?? null}
          uploadPath={routes.media.avatar}
          variant="avatar"
          onUploaded={() => refetch()}
          onRemove={removeProfilePhoto}
        />
      </FormSection>
    </FormView>
  );
}
