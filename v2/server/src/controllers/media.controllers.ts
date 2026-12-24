import { fromNodeHeaders } from 'better-auth/node';
import type { Request, Response } from 'express';

import { auth } from '@/lib/auth/auth';
import { ApiError, sendData } from '@/lib/core/http';
import { removeUnusedLogo } from '@/lib/media/image-cleanup';
import { deleteImage, uploadImage } from '@/lib/media/object-storage';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { replaceOrganisationLogoQuery } from '@/models/organisation.models';
import { uploadedImageSchema } from '@vizibble/shared/media';

function imageBuffer(req: Request) {
  if (!req.file) {
    throw new ApiError(400, 'Choose an image to upload.');
  }

  return req.file.buffer;
}

export async function uploadAvatarController(req: Request, res: Response) {
  const { url, emailUrl } = await uploadImage(imageBuffer(req), 'avatars');

  // Saved here, not by the browser, so a failed save can't leave the new file behind.
  // Better Auth's update hook then removes the previous photo.
  try {
    await auth.api.updateUser({ body: { image: url }, headers: fromNodeHeaders(req.headers) });
  } catch (error) {
    await deleteImage(url, 'avatars');
    throw error;
  }

  return sendData(res, { url, emailUrl }, 200, uploadedImageSchema);
}

export async function uploadOrganisationLogoController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const { url, emailUrl } = await uploadImage(imageBuffer(req), 'organisation-logos');

  let previous;

  try {
    previous = await replaceOrganisationLogoQuery(organisationId, url, emailUrl);
  } catch (error) {
    await deleteImage(url, 'organisation-logos');
    throw error;
  }

  if (!previous) {
    await deleteImage(url, 'organisation-logos');
    throw new ApiError(404, 'Organisation not found.');
  }

  await removeUnusedLogo(previous.logo);

  return sendData(res, { url, emailUrl }, 200, uploadedImageSchema);
}

export async function removeOrganisationLogoController(req: Request, res: Response) {
  const previous = await replaceOrganisationLogoQuery(currentOrganisationId(req), null, null);

  if (!previous) {
    throw new ApiError(404, 'Organisation not found.');
  }

  await removeUnusedLogo(previous.logo);

  return res.status(204).end();
}

export async function uploadReportImageController(req: Request, res: Response) {
  const { url, emailUrl } = await uploadImage(imageBuffer(req), 'report-images');

  return sendData(res, { url, emailUrl }, 200, uploadedImageSchema);
}
