import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createDeviceController,
  deleteDeviceController,
  getDeviceController,
  listDevicesController,
  rotateDeviceKeyController,
  updateDeviceController,
} from '@/controllers/devices.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const devicesRouter = Router();

devicesRouter
  .route(routes.devices.collection)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ device: ['read'] }), listDevicesController)
  .post(requirePermission({ device: ['create'] }), createDeviceController);

devicesRouter
  .route(routes.devices.item)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ device: ['read'] }), getDeviceController)
  .patch(requirePermission({ device: ['update'] }), updateDeviceController)
  .delete(requirePermission({ device: ['delete'] }), deleteDeviceController);

devicesRouter
  .route(routes.devices.rotateKey)
  .all(requireUser, requireOrganisationMember)
  .post(requirePermission({ device: ['update'] }), rotateDeviceKeyController);
