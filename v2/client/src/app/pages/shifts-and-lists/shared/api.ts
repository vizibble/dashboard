import { api } from '@/app/shared/utils/api/api-request';
import {
  type CreateOptionInput,
  listOptionSchema,
  pickListSchema,
  type SaveOptionInput,
} from '@vizibble/shared/lists';
import { buildPath, routes } from '@vizibble/shared/routes';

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
