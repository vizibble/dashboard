import type { Request, Response } from 'express';

import { ApiError, sendData } from '@/lib/core/http';
import { uploadImage } from '@/lib/media/object-storage';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { updateOrganisationLogoQuery } from '@/models/organisation.models';
import { uploadedImageSchema } from '@vizibble/shared/media';

function imageBuffer(req: Request) {
  if (!req.file) {
    throw new ApiError(400, 'Choose an image to upload.');
  }

  return req.file.buffer;
}

export async function uploadAvatarController(req: Request, res: Response) {
  const { url, emailUrl } = await uploadImage(imageBuffer(req), 'avatars');

  return sendData(res, { url, emailUrl }, 200, uploadedImageSchema);
}

export async function uploadOrganisationLogoController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const { url, emailUrl } = await uploadImage(imageBuffer(req), 'organisation-logos');

  const updated = await updateOrganisationLogoQuery(organisationId, url, emailUrl);

  if (!updated) {
    throw new ApiError(404, 'Organisation not found.');
  }

  return sendData(res, { url, emailUrl }, 200, uploadedImageSchema);
}

export async function uploadReportImageController(req: Request, res: Response) {
  const { url, emailUrl } = await uploadImage(imageBuffer(req), 'report-images');

  return sendData(res, { url, emailUrl }, 200, uploadedImageSchema);
}
