import { routes } from '@vizibble/shared/routes';
import { type RequestHandler, Router } from 'express';
import multer from 'multer';

import {
  removeOrganisationLogoController,
  uploadAvatarController,
  uploadOrganisationLogoController,
  uploadReportImageController,
} from '@/controllers/media.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { ApiError } from '@/lib/core/http';
import { consumeRateLimit } from '@/lib/core/redis';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { currentUserId, requireUser } from '@/middleware/require-user';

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

// Every upload costs processing and storage, so one person can't send them without end.
const uploadLimit: RequestHandler = async (req, _res, next) => {
  const { allowed } = await consumeRateLimit(`upload:${currentUserId(req)}`, { window: 10 * 60, max: 20 });

  next(allowed ? undefined : new ApiError(429, 'Too many uploads. Please wait 10 minutes.'));
};

export const mediaRouter = Router();

mediaRouter.post(
  routes.media.avatar,
  requireUser,
  uploadLimit,
  imageUpload.single('image'),
  uploadAvatarController,
);

mediaRouter.post(
  routes.media.organisationLogo,
  requireUser,
  requireOrganisationMember,
  requirePermission({ settings: ['update'] }),
  uploadLimit,
  imageUpload.single('image'),
  uploadOrganisationLogoController,
);

mediaRouter.delete(
  routes.media.organisationLogo,
  requireUser,
  requireOrganisationMember,
  requirePermission({ settings: ['update'] }),
  removeOrganisationLogoController,
);

mediaRouter.post(
  routes.media.reportImage,
  requireUser,
  requireOrganisationMember,
  requirePermission({ report: ['update'] }),
  uploadLimit,
  imageUpload.single('image'),
  uploadReportImageController,
);
