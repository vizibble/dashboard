import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';
import multer from 'multer';

import {
  uploadAvatarController,
  uploadOrganisationLogoController,
  uploadReportImageController,
} from '@/controllers/media.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { ApiError } from '@/lib/core/http';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      callback(null, true);

      return;
    }

    callback(new ApiError(400, 'Choose a JPEG, PNG or WebP image.'));
  },
});

export const mediaRouter = Router();

mediaRouter.post(routes.media.avatar, requireUser, imageUpload.single('image'), uploadAvatarController);

mediaRouter.post(
  routes.media.organisationLogo,
  requireUser,
  requireOrganisationMember,
  requirePermission({ settings: ['update'] }),
  imageUpload.single('image'),
  uploadOrganisationLogoController,
);

mediaRouter.post(
  routes.media.reportImage,
  requireUser,
  requireOrganisationMember,
  requirePermission({ report: ['update'] }),
  imageUpload.single('image'),
  uploadReportImageController,
);
