import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createLocationController,
  deleteLocationController,
  getLocationController,
  listLocationsController,
  updateLocationController,
} from '@/controllers/locations.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const locationsRouter = Router();

locationsRouter
  .route(routes.locations.collection)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ location: ['read'] }), listLocationsController)
  .post(requirePermission({ location: ['create'] }), createLocationController);

locationsRouter
  .route(routes.locations.item)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ location: ['read'] }), getLocationController)
  .patch(requirePermission({ location: ['update'] }), updateLocationController)
  .delete(requirePermission({ location: ['delete'] }), deleteLocationController);
