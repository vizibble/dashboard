import { queryOptions, skipToken } from '@tanstack/react-query';

import { getAlert, getAlertEvents, getAlerts, previewAlert } from '@/app/pages/alerts/shared/api';
import type { AlertInput } from '@/app/pages/alerts/shared/types';

/** Query definitions for alerts. Keys: ['alerts', organisationId, scope, ...params]. */
export const alertQueries = {
  all: (organisationId: string) => ['alerts', organisationId] as const,
  list: (organisationId: string) =>
    queryOptions({
      queryKey: [...alertQueries.all(organisationId), 'list'] as const,
      queryFn: ({ signal }) => getAlerts(organisationId, signal),
    }),
  detail: (organisationId: string, alertId: string) =>
    queryOptions({
      queryKey: [...alertQueries.all(organisationId), 'detail', alertId] as const,
      queryFn: ({ signal }) => getAlert(organisationId, alertId, signal),
    }),
  events: (organisationId: string, alertId: string) =>
    queryOptions({
      queryKey: [...alertQueries.all(organisationId), 'events', alertId] as const,
      queryFn: ({ signal }) => getAlertEvents(organisationId, alertId, signal),
    }),
  /** Checks live data, so an unchanged draft reuses its result for half a minute. Null waits. */
  preview: (organisationId: string, values: AlertInput | null) =>
    queryOptions({
      queryKey: [...alertQueries.all(organisationId), 'preview', values] as const,
      queryFn: values ? ({ signal }) => previewAlert(organisationId, values, signal) : skipToken,
      staleTime: 30_000,
      retry: false,
    }),
};
