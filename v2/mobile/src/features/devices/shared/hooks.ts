import { skipToken, useQuery } from '@tanstack/react-query';
import type { DiscoveredMetric } from '@vizibble/shared/analytics';

import {
  fetchDevice,
  fetchDeviceContext,
  fetchDevices,
  fetchDeviceStatus,
  fetchLocations,
  fetchMetrics,
  fetchReadings,
} from './api';

export function useDevices(organisationId: string | undefined) {
  return useQuery({
    queryKey: ['devices', organisationId],
    queryFn: organisationId ? ({ signal }) => fetchDevices(organisationId, signal) : skipToken,
  });
}

export function useDevice(organisationId: string | undefined, deviceId: string | undefined) {
  return useQuery({
    queryKey: ['device', organisationId, deviceId],
    queryFn:
      organisationId && deviceId ? ({ signal }) => fetchDevice(organisationId, deviceId, signal) : skipToken,
    refetchInterval: 60_000,
  });
}

/** Operator, item, target… on the device now. Members whose role can't read them get an error. */
export function useDeviceContext(organisationId: string | undefined, deviceId: string | undefined) {
  return useQuery({
    queryKey: ['device-context', organisationId, deviceId],
    queryFn:
      organisationId && deviceId
        ? ({ signal }) => fetchDeviceContext(organisationId, deviceId, signal)
        : skipToken,
    refetchInterval: 60_000,
  });
}

export function useDeviceStatuses(organisationId: string | undefined) {
  return useQuery({
    queryKey: ['device-statuses', organisationId],
    queryFn: organisationId ? ({ signal }) => fetchDeviceStatus(organisationId, signal) : skipToken,
    refetchInterval: 60_000,
  });
}

export function useLocations(organisationId: string | undefined) {
  return useQuery({
    queryKey: ['locations', organisationId],
    queryFn: organisationId ? ({ signal }) => fetchLocations(organisationId, signal) : skipToken,
  });
}

/** What the organisation's devices measure, or what one device does. */
export function useMetrics(organisationId: string | undefined, deviceId?: string) {
  return useQuery({
    queryKey: ['metrics', organisationId, deviceId],
    queryFn: organisationId
      ? ({ signal }) => fetchMetrics(organisationId, deviceId ? [deviceId] : [], signal)
      : skipToken,
    staleTime: 5 * 60_000,
  });
}

/** The newest value of everything a device measures, keyed by metric. */
export function useLatestReadings(
  organisationId: string | undefined,
  deviceId: string,
  metrics: DiscoveredMetric[] | undefined,
) {
  return useQuery({
    queryKey: ['latest-readings', organisationId, deviceId, metrics?.map((metric) => metric.key)],
    queryFn:
      organisationId && metrics?.length
        ? async ({ signal }) => {
            const { results } = await fetchReadings(
              organisationId,
              metrics.slice(0, 100).map((metric) => ({
                id: metric.key,
                scope: { device_ids: [deviceId] },
                metric_key: metric.key,
                aggregation: 'latest',
                mode: 'summary',
                time_range: '7d',
              })),
              signal,
            );

            return new Map(results.map((result) => [result.id, result.values[0]]));
          }
        : skipToken,
    refetchInterval: 60_000,
  });
}

/** One reading over the last 24 hours. A running total is shown as what it added. */
export function useReadingTrend(
  organisationId: string | undefined,
  deviceId: string,
  metric: DiscoveredMetric,
) {
  return useQuery({
    queryKey: ['reading-trend', organisationId, deviceId, metric.key, metric.is_counter, metric.adds_up],
    queryFn: organisationId
      ? ({ signal }) =>
          fetchReadings(
            organisationId,
            [
              {
                id: metric.key,
                scope: { device_ids: [deviceId] },
                metric_key: metric.key,
                aggregation: metric.is_counter ? 'increase' : metric.adds_up ? 'sum' : 'avg',
                time_range: '24h',
              },
            ],
            signal,
          )
      : skipToken,
    refetchInterval: 60_000,
  });
}
