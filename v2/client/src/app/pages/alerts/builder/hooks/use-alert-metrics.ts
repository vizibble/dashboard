import { deviceStateMetrics } from '@vizibble/shared/alerts';
import { oeeContextKeys } from '@vizibble/shared/context';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import type { AlertSource } from '@/app/pages/alerts/shared/types';
import { useDiscoverMetrics } from '@/app/pages/dashboards/shared/hooks/use-dashboard-queries';
import { useFetchParameters } from '@/app/pages/templates/shared/hooks/use-template-queries';

/**
 * What an alert can watch: the number readings of the devices it watches, the devices' own state, and
 * job details, which are watched for a change. Nothing chosen = the whole organisation.
 */
export function useAlertMetrics(sources: AlertSource[]) {
  const { organisation } = useOrganisationContext();

  const { data: readings = [], isLoading } = useDiscoverMetrics(organisation.id, {
    device_ids: sources.flatMap((source) => (source.device_id ? [source.device_id] : [])),
    location_ids: sources.flatMap((source) => (source.location_id ? [source.location_id] : [])),
    template_ids: sources.flatMap((source) => (source.template_id ? [source.template_id] : [])),
    include_child_locations: true,
  });

  const stateMetrics = deviceStateMetrics.map((metric) => ({ ...metric, device_count: 0 }));

  const { data: parameters = [] } = useFetchParameters(organisation.id);

  const details = parameters
    .filter(
      ({ kind, recorded_on, key }) =>
        // Every rejected piece would be a change.
        kind === 'context' && recorded_on === 'device' && key !== oeeContextKeys.rejected,
    )
    .map((detail) => ({ ...detail, device_count: 0 }));

  const limited = readings.filter(({ data_type }) => data_type === 'number' || data_type === 'integer');

  return {
    data: [...limited, ...stateMetrics, ...details],
    isDetail: (key: string) => details.some((detail) => detail.key === key),
    isLoading,
  };
}
