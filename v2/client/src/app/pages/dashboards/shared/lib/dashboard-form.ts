import { z } from 'zod';

import type {
  CreateDashboardInput,
  DashboardDetail,
  DashboardTarget,
} from '@/app/pages/dashboards/shared/types';

export const dashboardFormSchema = z.object({
  name: z.string().min(1, 'Name is required.').max(160),
  description: z.string().max(2000).optional(),
  shared: z.boolean(),
  isDefault: z.boolean(),
});

/** Fields of the dashboard settings form. */
export type DashboardFormValues = z.infer<typeof dashboardFormSchema>;

/**
 * Form values: an existing dashboard's settings, or empty for a new one. The first dashboard on a
 * page becomes its default, so it opens automatically.
 */
export function dashboardFormDefaults(
  existing: DashboardDetail | null,
  isFirst: boolean,
): DashboardFormValues {
  if (existing) {
    return {
      name: existing.name,
      description: existing.description ?? '',
      shared: existing.visibility === 'organisation',
      isDefault: existing.is_default,
    };
  }

  return { name: '', description: '', shared: true, isDefault: isFirst };
}

type DashboardSettingsInput = Pick<
  CreateDashboardInput,
  'name' | 'description' | 'visibility' | 'is_default'
>;

/** Request body for the dashboard form. Trims text and maps sharing to visibility. */
export function toDashboardInput(values: DashboardFormValues): DashboardSettingsInput {
  return {
    name: values.name.trim(),
    description: values.description?.trim() || null,
    visibility: values.shared ? 'organisation' : 'private',
    is_default: values.isDefault,
  };
}

/** A new dashboard belongs to the organisation, location, device or template it was created on. */
export function toCreateDashboardInput(
  values: DashboardFormValues,
  target: DashboardTarget,
): CreateDashboardInput {
  const input = {
    ...toDashboardInput(values),
    scope: target.scope,
    location_id: null,
    device_id: null,
    template_id: null,
  };

  if (target.scope === 'location') {
    return { ...input, location_id: target.locationId };
  }
  if (target.scope === 'device') {
    return { ...input, device_id: target.deviceId };
  }
  if (target.scope === 'template') {
    return { ...input, template_id: target.templateId };
  }

  return input;
}
