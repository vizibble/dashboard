import type { DashboardTarget } from '@/app/pages/dashboards/shared/types';

/** The id of the location, device or template a dashboard target points at; none for the organisation. */
export function targetIds(target: DashboardTarget) {
  if (target.scope === 'location') {
    return { location_id: target.locationId };
  }
  if (target.scope === 'device') {
    return { device_id: target.deviceId };
  }
  if (target.scope === 'template') {
    return { template_id: target.templateId };
  }

  return {};
}
