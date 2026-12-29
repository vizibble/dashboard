import { useMutation, useQueryClient } from '@tanstack/react-query';

import { analyticsQueries, dashboardQueries } from '@/app/pages/dashboards/shared/queries';
import { deviceQueries } from '@/app/pages/devices/shared/queries';
import { contextQueries, jobCardQueries } from '@/app/pages/job-cards/shared/queries';
import { listQueries } from '@/app/pages/shifts-and-lists/shared/queries';
import {
  createParameter,
  createTemplate,
  createUnit,
  deleteTemplate,
  replaceTemplateParameters,
  updateParameter,
  updateTemplate,
} from '@/app/pages/templates/shared/api';
import { templateQueries } from '@/app/pages/templates/shared/queries';
import type {
  CreateParameterInput,
  CreateTemplateValues,
  CreateUnitInput,
  Template,
  TemplateParameterInput,
  UpdateParameterInput,
  UpdateTemplateInput,
} from '@/app/pages/templates/shared/types';

/** Caches the returned template and refreshes what depends on it. */
function useStoreTemplate(organisationId: string) {
  const queryClient = useQueryClient();

  return async (template: Template) => {
    queryClient.setQueryData(templateQueries.detail(organisationId, template.id).queryKey, template);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: templateQueries.list(organisationId).queryKey }),
      // Pick lists show once a template uses them.
      queryClient.invalidateQueries({ queryKey: listQueries.all(organisationId) }),
    ]);
  };
}

/** Creates a template together with its parameters. */
export function useCreateTemplate(organisationId: string) {
  const storeTemplate = useStoreTemplate(organisationId);

  return useMutation({
    mutationFn: (values: CreateTemplateValues) => createTemplate(organisationId, values),
    onSuccess: storeTemplate,
  });
}

export function useUpdateTemplate(organisationId: string) {
  const queryClient = useQueryClient();

  const storeTemplate = useStoreTemplate(organisationId);

  return useMutation({
    mutationFn: ({ templateId, values }: { templateId: string; values: UpdateTemplateInput }) =>
      updateTemplate(organisationId, templateId, values),
    onSuccess: async (template) => {
      await Promise.all([
        storeTemplate(template),
        // Devices and device status show their template's name.
        queryClient.invalidateQueries({ queryKey: deviceQueries.all(organisationId) }),
        queryClient.invalidateQueries({ queryKey: analyticsQueries.all(organisationId) }),
      ]);
    },
  });
}

/** Replaces a template's parameters. Devices using it pick up the change automatically. */
export function useReplaceTemplateParameters(organisationId: string) {
  const queryClient = useQueryClient();

  const storeTemplate = useStoreTemplate(organisationId);

  return useMutation({
    mutationFn: ({ templateId, parameters }: { templateId: string; parameters: TemplateParameterInput[] }) =>
      replaceTemplateParameters(organisationId, templateId, parameters),
    onSuccess: async (template) => {
      await Promise.all([
        storeTemplate(template),
        // They are also what job, stop and reject forms ask for.
        queryClient.invalidateQueries({ queryKey: contextQueries.all(organisationId) }),
        // Parameters define which metrics dashboards can chart.
        queryClient.invalidateQueries({ queryKey: analyticsQueries.all(organisationId) }),
      ]);
    },
  });
}

/** Deletes a template (only allowed when no devices use it). */
export function useDeleteTemplate(organisationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (templateId: string) => deleteTemplate(organisationId, templateId),
    onSuccess: async (_, templateId) => {
      queryClient.removeQueries({
        queryKey: templateQueries.detail(organisationId, templateId).queryKey,
        exact: true,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: templateQueries.list(organisationId).queryKey }),
        queryClient.invalidateQueries({ queryKey: listQueries.all(organisationId) }),
        // Template-scoped dashboards and analytics go with the template.
        queryClient.invalidateQueries({ queryKey: dashboardQueries.lists(organisationId) }),
        queryClient.invalidateQueries({ queryKey: analyticsQueries.all(organisationId) }),
      ]);
    },
  });
}

/** Changes one of the organisation's own fields, everywhere it is used. */
export function useUpdateParameter(organisationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: UpdateParameterInput }) =>
      updateParameter(organisationId, id, values),
    // The name and list show on the Jobs page too.
    onSuccess: () =>
      Promise.all(
        [templateQueries, listQueries, contextQueries, jobCardQueries].map((queries) =>
          queryClient.invalidateQueries({ queryKey: queries.all(organisationId) }),
        ),
      ),
  });
}

/** Adds a field to the organisation's catalogue: a parameter, or a unit of what is made. */
export function useCreateParameter(organisationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (values: CreateParameterInput | CreateUnitInput) =>
      'base_id' in values ? createUnit(organisationId, values) : createParameter(organisationId, values),
    onSuccess: async (definition) => {
      // Show the new parameter in the picker right away, then confirm with the server.
      queryClient.setQueryData(templateQueries.catalogue(organisationId).queryKey, (current) =>
        current ? [...current, definition] : current,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: templateQueries.catalogue(organisationId).queryKey }),
        queryClient.invalidateQueries({ queryKey: listQueries.all(organisationId) }),
      ]);
    },
  });
}
