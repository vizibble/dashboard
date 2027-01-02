import { deviceContextSchema } from '@vizibble/shared/context';
import {
  type CreateJobsInput,
  type CreateRejectInput,
  jobScheduleSchema,
  jobSchema,
  type StartJobInput,
  type UndoJobsInput,
  type UpdateJobInput,
  type UpdateJobRunInput,
} from '@vizibble/shared/jobs';
import { buildPath, routes } from '@vizibble/shared/routes';
import { z } from 'zod';

import { api } from '@/app/shared/utils/api/api-request';

/** Every open job, and the last finished one of each device. */
export function getJobs(organisationId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.jobs.collection, { organisationId }), jobSchema.array(), { signal });
}

export function getJobSchedule(
  organisationId: string,
  params: { date?: string; days: number },
  signal?: AbortSignal,
) {
  return api.get(buildPath(routes.jobs.schedule, { organisationId }), jobScheduleSchema, { params, signal });
}

export function createJobs(organisationId: string, values: CreateJobsInput) {
  return api.post(buildPath(routes.jobs.collection, { organisationId }), values, jobSchema.array());
}

export function startJob(organisationId: string, jobId: string, values: StartJobInput) {
  return api.post(buildPath(routes.jobs.start, { organisationId, jobId }), values, jobSchema);
}

/** Changes a job that has not started. */
export function updateJob(organisationId: string, jobId: string, values: UpdateJobInput) {
  return api.patch(buildPath(routes.jobs.item, { organisationId, jobId }), values, jobSchema);
}

export function updateJobRun(organisationId: string, runId: string, values: UpdateJobRunInput) {
  return api.patch(buildPath(routes.jobRuns.item, { organisationId, runId }), values, jobSchema);
}

export function undoJobs(organisationId: string, values: UndoJobsInput) {
  return api.post(buildPath(routes.jobs.undo, { organisationId }), values, z.undefined());
}

export function deleteJob(organisationId: string, jobId: string) {
  return api.delete(buildPath(routes.jobs.item, { organisationId, jobId }));
}

export function getDeviceContext(organisationId: string, deviceId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.context.device, { organisationId, deviceId }), deviceContextSchema, {
    signal,
  });
}

export function addReject(organisationId: string, runId: string, values: CreateRejectInput) {
  return api.post(buildPath(routes.jobRuns.rejects, { organisationId, runId }), values, jobSchema);
}

export function deleteReject(organisationId: string, runId: string, rejectId: string) {
  return api.delete(buildPath(routes.jobRuns.reject, { organisationId, runId, rejectId }));
}
