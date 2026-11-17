import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

import {
  createDashboardController,
  createWidgetController,
  deleteDashboardController,
  deleteShareLinkController,
  deleteWidgetController,
  getDashboardController,
  getPublicDashboardController,
  getShareLinkController,
  listDashboardsController,
  queryPublicDashboardController,
  replaceShareLinkController,
  updateDashboardController,
  updateLayoutController,
  updateWidgetController,
} from '@/controllers/dashboards.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const dashboardsRouter = Router();

dashboardsRouter
  .route(routes.dashboards.collection)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ dashboard: ['read'] }), listDashboardsController)
  .post(requirePermission({ dashboard: ['create'] }), createDashboardController);

dashboardsRouter
  .route(routes.dashboards.item)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ dashboard: ['read'] }), getDashboardController)
  .patch(requirePermission({ dashboard: ['update'] }), updateDashboardController)
  .delete(requirePermission({ dashboard: ['delete'] }), deleteDashboardController);

dashboardsRouter
  .route(routes.dashboards.widgets)
  .all(requireUser, requireOrganisationMember)
  .post(requirePermission({ dashboard: ['update'] }), createWidgetController);

dashboardsRouter
  .route(routes.dashboards.widget)
  .all(requireUser, requireOrganisationMember)
  .put(requirePermission({ dashboard: ['update'] }), updateWidgetController)
  .delete(requirePermission({ dashboard: ['update'] }), deleteWidgetController);

dashboardsRouter
  .route(routes.dashboards.layout)
  .all(requireUser, requireOrganisationMember)
  .put(requirePermission({ dashboard: ['update'] }), updateLayoutController);

dashboardsRouter
  .route(routes.dashboards.share)
  .all(requireUser, requireOrganisationMember, requirePermission({ dashboard: ['update'] }))
  .get(getShareLinkController)
  .put(replaceShareLinkController)
  .delete(deleteShareLinkController);

// Public, read-only access through a share link: the token in the path is the only credential.
// Per IP; a wall display refreshing every 10s with a few viewers stays well under this.
const publicLimit = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

dashboardsRouter.get(routes.publicDashboards.item, publicLimit, getPublicDashboardController);
dashboardsRouter.post(routes.publicDashboards.query, publicLimit, queryPublicDashboardController);
