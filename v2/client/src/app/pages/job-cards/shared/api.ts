import { api } from '@/app/shared/utils/api/api-request';
import { deviceContextSchema } from '@vizibble/shared/context';
import {
  type CreateJobCardInput,
  type CreateRejectInput,
  jobCardSchema,
  type UpdateJobCardInput,
} from '@vizibble/shared/job-cards';
import { buildPath, routes } from '@vizibble/shared/routes';

export function getJobCards(organisationId: string, deviceId?: string, signal?: AbortSignal) {
  const path = buildPath(routes.jobCards.collection, { organisationId });

  const url = deviceId ? `${path}?device_id=${encodeURIComponent(deviceId)}` : path;

  return api.get(url, jobCardSchema.array(), { signal });
}

export function createJobCard(organisationId: string, values: CreateJobCardInput) {
  return api.post(buildPath(routes.jobCards.collection, { organisationId }), values, jobCardSchema);
}

export function updateJobCard(organisationId: string, jobCardId: string, values: UpdateJobCardInput) {
  return api.patch(buildPath(routes.jobCards.item, { organisationId, jobCardId }), values, jobCardSchema);
}

export function deleteJobCard(organisationId: string, jobCardId: string) {
  return api.delete(buildPath(routes.jobCards.item, { organisationId, jobCardId }));
}

export function getDeviceContext(organisationId: string, deviceId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.context.device, { organisationId, deviceId }), deviceContextSchema, {
    signal,
  });
}

export function addReject(organisationId: string, jobCardId: string, values: CreateRejectInput) {
  return api.post(buildPath(routes.jobCards.rejects, { organisationId, jobCardId }), values, jobCardSchema);
}

export function deleteReject(organisationId: string, jobCardId: string, rejectId: string) {
  return api.delete(buildPath(routes.jobCards.reject, { organisationId, jobCardId, rejectId }));
}
