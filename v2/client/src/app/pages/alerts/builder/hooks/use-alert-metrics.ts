import { machineStateMetrics } from '@vizibble/shared/alerts';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import type { AlertSource } from '@/app/pages/alerts/shared/types';
import { useDiscoverMetrics } from '@/app/pages/dashboards/shared/hooks/use-dashboard-queries';

/**
 * What an alert can watch: the readings of the machines it watches, and the machines' own state.
 * Nothing chosen = the whole organisation.
 */
export function useAlertMetrics(sources: AlertSource[]) {
  const { organisation } = useOrganisationContext();

  const { data: readings = [], isLoading } = useDiscoverMetrics(organisation.id, {
    device_ids: sources.flatMap((source) => (source.device_id ? [source.device_id] : [])),
    location_ids: sources.flatMap((source) => (source.location_id ? [source.location_id] : [])),
    template_ids: sources.flatMap((source) => (source.template_id ? [source.template_id] : [])),
    include_child_locations: true,
  });

  const stateMetrics = machineStateMetrics.map((metric) => ({ ...metric, device_count: 0 }));

  return { data: [...readings, ...stateMetrics], isLoading };
}
