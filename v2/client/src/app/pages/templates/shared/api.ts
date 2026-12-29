import { buildPath, routes } from '@vizibble/shared/routes';
import { parameterSchema, templateSchema, templateSummarySchema } from '@vizibble/shared/templates';

import type {
  CreateParameterInput,
  CreateTemplateValues,
  CreateUnitInput,
  TemplateParameterInput,
  UpdateParameterInput,
  UpdateTemplateInput,
} from '@/app/pages/templates/shared/types';
import { api } from '@/app/shared/utils/api/api-request';

export function getTemplates(organisationId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.templates.collection, { organisationId }), templateSummarySchema.array(), {
    signal,
  });
}

export function getTemplate(organisationId: string, templateId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.templates.item, { organisationId, templateId }), templateSchema, {
    signal,
  });
}

export function createTemplate(organisationId: string, values: CreateTemplateValues) {
  const { parameters, ...templateValues } = values;

  return api.post(
    buildPath(routes.templates.collection, { organisationId }),
    {
      ...templateValues,
      parameters: parameters.map(({ parameter_id, required }) => ({ parameter_id, required })),
    },
    templateSchema,
  );
}

export function updateTemplate(organisationId: string, templateId: string, values: UpdateTemplateInput) {
  return api.patch(buildPath(routes.templates.item, { organisationId, templateId }), values, templateSchema);
}

export function replaceTemplateParameters(
  organisationId: string,
  templateId: string,
  parameters: TemplateParameterInput[],
) {
  return api.put(
    buildPath(routes.templates.parameters, { organisationId, templateId }),
    {
      parameters: parameters.map(({ parameter_id, required }) => ({ parameter_id, required })),
    },
    templateSchema,
  );
}

export function deleteTemplate(organisationId: string, templateId: string) {
  return api.delete(buildPath(routes.templates.item, { organisationId, templateId }));
}

export function getParameters(organisationId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.parameters.collection, { organisationId }), parameterSchema.array(), {
    signal,
  });
}

export function updateParameter(organisationId: string, parameterId: string, values: UpdateParameterInput) {
  return api.patch(
    buildPath(routes.parameters.item, { organisationId, parameterId }),
    values,
    parameterSchema,
  );
}

/** Adds a unit of what is made; returns its amount field. */
export function createUnit(organisationId: string, values: CreateUnitInput) {
  return api.post(buildPath(routes.parameters.units, { organisationId }), values, parameterSchema);
}

export function createParameter(organisationId: string, values: CreateParameterInput) {
  return api.post(buildPath(routes.parameters.collection, { organisationId }), values, parameterSchema);
}
