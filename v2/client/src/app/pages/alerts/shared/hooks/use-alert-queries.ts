import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';

import { alertQueries } from '@/app/pages/alerts/shared/queries';
import type { AlertInput } from '@/app/pages/alerts/shared/types';

/** Refreshes every half minute so "alerting" counts stay current while the page is open. */
export function useFetchAlerts(organisationId: string) {
  return useQuery({ ...alertQueries.list(organisationId), refetchInterval: 30_000 });
}

export function useFetchAlert(organisationId: string, alertId: string | undefined) {
  const options = alertQueries.detail(organisationId, alertId ?? '');

  return useQuery({ ...options, queryFn: alertId ? options.queryFn : skipToken });
}

export function useFetchAlertEvents(organisationId: string, alertId: string | undefined) {
  const options = alertQueries.events(organisationId, alertId ?? '');

  return useQuery({ ...options, queryFn: alertId ? options.queryFn : skipToken });
}

/** Keeps the last result on screen while the next draft is checked; skipped until previewable. */
export function useAlertPreview(organisationId: string, values: AlertInput | null) {
  return useQuery({ ...alertQueries.preview(organisationId, values), placeholderData: keepPreviousData });
}
