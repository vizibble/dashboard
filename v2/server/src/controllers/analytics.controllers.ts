import type { Request, Response } from 'express';

import { OFFLINE_AFTER_SECONDS, resolveScope, runAnalyticsBatch } from '@/lib/analytics/analytics-engine';
import { body, parse, sendData, textParam } from '@/lib/core/http';
import { discoverMetricsQuery } from '@/models/analytics.models';
import { findCalendarQuery } from '@/models/settings.models';
import {
  analyticsBatchResultSchema,
  analyticsBatchSchema,
  deviceStatusListSchema,
  discoveredMetricSchema,
  metricDiscoverySchema,
} from '@vizibble/shared/analytics';

function organisationParam(req: Request) {
  return textParam(req.params.organisationId, 'organisation id');
}

export async function runAnalyticsController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const { queries } = parse(analyticsBatchSchema, body(req));

  const calendar = await findCalendarQuery(organisationId);

  const results = await runAnalyticsBatch(calendar, queries);

  return sendData(res, { timezone: calendar.timezone, results }, 200, analyticsBatchResultSchema);
}

export async function discoverMetricsController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const { scope } = parse(metricDiscoverySchema, body(req));

  const { devices } = await resolveScope(organisationId, scope);

  const rows = await discoverMetricsQuery(devices.map((device) => device.id));

  return sendData(
    res,
    rows.map((row) => ({ ...row })),
    200,
    discoveredMetricSchema.array(),
  );
}

export function deviceStatus(lastSeenAt: Date | null, now: number) {
  if (!lastSeenAt) {
    return 'never';
  }

  return now - lastSeenAt.getTime() <= OFFLINE_AFTER_SECONDS * 1000 ? 'online' : 'offline';
}

export async function listDeviceStatusController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const { devices } = await resolveScope(organisationId, {
    device_ids: [],
    location_ids: [],
    template_ids: [],
    include_child_locations: true,
  });

  const now = Date.now();

  return sendData(
    res,
    {
      offlineAfterSeconds: OFFLINE_AFTER_SECONDS,
      devices: devices.map((device) => ({
        id: device.id,
        name: device.name,
        locationId: device.locationId ?? '',
        templateName: device.templateName,
        lastSeenAt: device.lastSeenAt,
        status: deviceStatus(device.lastSeenAt, now),
      })),
    },
    200,
    deviceStatusListSchema,
  );
}
