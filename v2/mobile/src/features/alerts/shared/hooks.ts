import { skipToken, useQuery } from '@tanstack/react-query';

import {
  alertCondition,
  describeAlertCondition,
  deviceStateMetric,
  type AlertSummary,
} from '@vizibble/shared/alerts';

import { useMetrics } from '@/features/devices/shared/hooks';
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

/** Alert rules in words, using each reading's name and unit: "Spindle temperature is above 80 °C". */
export function useAlertWording(organisationId: string | undefined) {
  const { data: metrics } = useMetrics(organisationId);

  const metricOf = (alert: AlertSummary) =>
    deviceStateMetric(alert.metric_key) ?? metrics?.find((metric) => metric.key === alert.metric_key);

  return {
    metricOf,
    condition: (alert: AlertSummary) => {
      const metric = metricOf(alert);

      return metric
        ? describeAlertCondition(alert, { label: metric.label, unit: metric.symbol ?? metric.unit })
        : alertCondition(alert);
    },
  };
}
