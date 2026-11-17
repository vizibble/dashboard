import type { TelemetryNotice } from '@vizibble/shared/dashboards';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';

import {
  isRealtimeConnected,
  onRealtimeStatus,
  watchOrganisationTelemetry,
} from '@/app/pages/dashboards/shared/realtime';

/**
 * Runs `onNotice` whenever devices in the organisation send readings, while `enabled`.
 * Returns whether the live connection is up, so callers can fall back to polling.
 */
export function useDashboardLive(
  organisationId: string,
  onNotice: (notice: TelemetryNotice) => void,
  enabled: boolean,
) {
  const handleNotice = useEffectEvent(onNotice);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    return watchOrganisationTelemetry(organisationId, (notice) => handleNotice(notice));
  }, [organisationId, enabled]);

  const connected = useSyncExternalStore(onRealtimeStatus, isRealtimeConnected, () => false);

  return enabled && connected;
}
