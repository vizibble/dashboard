import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createJobsController,
  createRejectController,
  deleteJobController,
  deleteRejectController,
  jobScheduleController,
  listJobsController,
  startJobController,
  undoJobsController,
  updateJobController,
  updateJobRunController,
} from '@/controllers/jobs.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const jobsRouter = Router();

const member = [requireUser, requireOrganisationMember] as const;

const canRead = requirePermission({ context: ['read'] });

const canUpdate = requirePermission({ context: ['update'] });

jobsRouter
  .route(routes.jobs.collection)
  .all(...member)
  .get(canRead, listJobsController)
  .post(canUpdate, createJobsController);

jobsRouter.get(routes.jobs.schedule, ...member, canRead, jobScheduleController);

// Before the job's own routes, so "undo" is not read as an id.
jobsRouter.post(routes.jobs.undo, ...member, canUpdate, undoJobsController);

jobsRouter.post(routes.jobs.start, ...member, canUpdate, startJobController);

jobsRouter
  .route(routes.jobs.item)
  .all(...member)
  .patch(canUpdate, updateJobController)
  .delete(requirePermission({ context: ['delete'] }), deleteJobController);

jobsRouter.patch(routes.jobRuns.item, ...member, canUpdate, updateJobRunController);

jobsRouter.post(routes.jobRuns.rejects, ...member, canUpdate, createRejectController);

jobsRouter.delete(routes.jobRuns.reject, ...member, canUpdate, deleteRejectController);
