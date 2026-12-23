import { authClient, unwrap } from '@/app/pages/(auth)/client';
import { FormSection } from '@/app/shared/components/layout/form-view';
import { ImageUpload } from '@/app/shared/components/media/image-upload';
import { routes } from '@vizibble/shared/routes';

/** Profile photos are personal and can be changed by the signed-in user. */
export function ProfilePhotoSection() {
  const { data: session } = authClient.useSession();

  return (
    <FormSection title="Your profile photo" columns={2}>
      <ImageUpload
        label="profile photo"
        description="JPEG, PNG or WebP. Drag and zoom to crop before saving."
        imageUrl={session?.user.image ?? null}
        uploadPath={routes.media.avatar}
        aspect={1}
        onUploaded={({ url }) =>
          unwrap(authClient.updateUser({ image: url }), "Couldn't update your profile photo.").then(
            () => undefined,
          )
        }
      />
    </FormSection>
  );
}
