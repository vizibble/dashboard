import { skipToken, useQuery } from '@tanstack/react-query';

import { fetchAlert, fetchAlertEvents, fetchAlerts } from './api';

export function useAlerts(organisationId: string | undefined) {
  return useQuery({
    queryKey: ['alerts', organisationId],
    queryFn: organisationId ? ({ signal }) => fetchAlerts(organisationId, signal) : skipToken,
    refetchInterval: 60_000,
  });
}

export function useAlert(organisationId: string | undefined, alertId: string) {
  return useQuery({
    queryKey: ['alerts', organisationId, alertId],
    queryFn: organisationId ? ({ signal }) => fetchAlert(organisationId, alertId, signal) : skipToken,
    refetchInterval: 60_000,
  });
}

export function useAlertEvents(organisationId: string | undefined, alertId: string) {
  return useQuery({
    queryKey: ['alerts', organisationId, alertId, 'events'],
    queryFn: organisationId ? ({ signal }) => fetchAlertEvents(organisationId, alertId, signal) : skipToken,
    refetchInterval: 60_000,
  });
}
