import {
  organisationSettingsSchema,
  type UpdateOrganisationSettingsInput,
} from '@vizibble/shared/organisation';
import { buildPath, routes } from '@vizibble/shared/routes';

import { api } from '@/app/shared/utils/api/api-request';

export function getSettings(organisationId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.settings.item, { organisationId }), organisationSettingsSchema, { signal });
}

/** Changes only the settings given; returns all of them. */
export function updateSettings(organisationId: string, values: UpdateOrganisationSettingsInput) {
  return api.patch(buildPath(routes.settings.item, { organisationId }), values, organisationSettingsSchema);
}

export function removeLogo(organisationId: string) {
  return api.delete(buildPath(routes.media.organisationLogo, { organisationId }));
}
