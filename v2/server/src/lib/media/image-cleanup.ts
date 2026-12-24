import { logger } from '@/lib/core/logger';
import { deleteImage } from '@/lib/media/object-storage';
import { isAvatarInUseQuery, isLogoInUseQuery } from '@/models/organisation.models';

// Better Auth lets a user set any image URL, so a file is only removed once nobody points at it.
// The change that replaced the image is already saved, so a failure here is logged, not thrown.
async function removeUnused(
  url: string | null | undefined,
  prefix: 'avatars' | 'organisation-logos',
  isInUse: (url: string) => Promise<boolean>,
) {
  try {
    if (url && !(await isInUse(url))) {
      await deleteImage(url, prefix);
    }
  } catch (error) {
    logger.warn('Could not check an old image', { url, error });
  }
}

export const removeUnusedAvatar = (url: string | null | undefined) =>
  removeUnused(url, 'avatars', isAvatarInUseQuery);

export const removeUnusedLogo = (url: string | null | undefined) =>
  removeUnused(url, 'organisation-logos', isLogoInUseQuery);
