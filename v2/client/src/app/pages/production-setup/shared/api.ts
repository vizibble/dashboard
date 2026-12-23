import { api } from '@/app/shared/utils/api/api-request';
import {
  type CreateStopReasonInput,
  stopReasonSchema,
  type UpdateStopReasonInput,
} from '@vizibble/shared/activity';
import {
  type CreateOptionInput,
  listOptionSchema,
  pickListSchema,
  type SaveOptionInput,
} from '@vizibble/shared/lists';
import { buildPath, routes } from '@vizibble/shared/routes';

export function getStopReasons(organisationId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.stopReasons.collection, { organisationId }), stopReasonSchema.array(), {
    signal,
  });
}

export function createStopReason(organisationId: string, values: CreateStopReasonInput) {
  return api.post(buildPath(routes.stopReasons.collection, { organisationId }), values, stopReasonSchema);
}

export function updateStopReason(organisationId: string, reasonId: string, values: UpdateStopReasonInput) {
  return api.patch(
    buildPath(routes.stopReasons.item, { organisationId, reasonId }),
    values,
    stopReasonSchema,
  );
}

export function deleteStopReason(organisationId: string, reasonId: string) {
  return api.delete(buildPath(routes.stopReasons.item, { organisationId, reasonId }));
}

export function getPickLists(organisationId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.lists.collection, { organisationId }), pickListSchema.array(), { signal });
}

export function createOption(organisationId: string, values: CreateOptionInput) {
  return api.post(buildPath(routes.lists.collection, { organisationId }), values, listOptionSchema);
}

export function updateOption(organisationId: string, optionId: string, values: SaveOptionInput) {
  return api.patch(buildPath(routes.lists.item, { organisationId, optionId }), values, listOptionSchema);
}

export function deleteOption(organisationId: string, optionId: string) {
  return api.delete(buildPath(routes.lists.item, { organisationId, optionId }));
}
