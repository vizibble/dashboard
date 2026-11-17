import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import { getSettingsController, updateSettingsController } from '@/controllers/settings.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const settingsRouter = Router();

settingsRouter
  .route(routes.settings.item)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ settings: ['read'] }), getSettingsController)
  .patch(requirePermission({ settings: ['update'] }), updateSettingsController);
