import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createOptionController,
  deleteOptionController,
  getListsController,
  updateOptionController,
} from '@/controllers/lists.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

/** Pick lists (operator, item, stop reason…). */
export const listsRouter = Router();

const member = [requireUser, requireOrganisationMember] as const;

listsRouter
  .route(routes.lists.collection)
  .all(...member)
  .get(requirePermission({ context: ['read'] }), getListsController)
  .post(requirePermission({ list: ['update'] }), createOptionController);

listsRouter
  .route(routes.lists.item)
  .all(...member)
  .patch(requirePermission({ list: ['update'] }), updateOptionController)
  .delete(requirePermission({ list: ['update'] }), deleteOptionController);
