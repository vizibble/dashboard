import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createJobCardController,
  createRejectController,
  deleteJobCardController,
  deleteRejectController,
  listJobCardsController,
  updateJobCardController,
} from '@/controllers/job-cards.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

/** Job cards: a job on a device, whose values are the device's context. */
export const jobCardsRouter = Router();

const member = [requireUser, requireOrganisationMember] as const;

jobCardsRouter
  .route(routes.jobCards.collection)
  .all(...member)
  .get(requirePermission({ context: ['read'] }), listJobCardsController)
  .post(requirePermission({ context: ['update'] }), createJobCardController);

jobCardsRouter
  .route(routes.jobCards.item)
  .all(...member)
  .patch(requirePermission({ context: ['update'] }), updateJobCardController)
  .delete(requirePermission({ context: ['delete'] }), deleteJobCardController);

jobCardsRouter
  .route(routes.jobCards.rejects)
  .all(...member)
  .post(requirePermission({ context: ['update'] }), createRejectController);

jobCardsRouter
  .route(routes.jobCards.reject)
  .all(...member)
  .delete(requirePermission({ context: ['update'] }), deleteRejectController);
