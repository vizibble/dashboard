import type { Request, Response } from 'express';

import { deviceStatus, resolveScope, runAnalyticsBatch } from '@/lib/analytics/analytics-engine';
import { body, parse, sendData } from '@/lib/core/http';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { discoverMetricsQuery } from '@/models/analytics.models';
import { findCalendarQuery } from '@/models/organisation.models';
import {
  analyticsBatchResultSchema,
  analyticsBatchSchema,
  deviceStatusListSchema,
  discoveredMetricSchema,
  metricDiscoverySchema,
} from '@vizibble/shared/analytics';

export async function runAnalyticsController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const { queries } = parse(analyticsBatchSchema, body(req));

  const calendar = await findCalendarQuery(organisationId);

  const results = await runAnalyticsBatch(calendar, queries);

  return sendData(res, { timezone: calendar.timezone, results }, 200, analyticsBatchResultSchema);
}

export async function discoverMetricsController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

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

export async function listDeviceStatusController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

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
      devices: devices.map((device) => ({
        id: device.id,
        name: device.name,
        locationId: device.locationId ?? '',
        templateName: device.templateName,
        lastSeenAt: device.lastSeenAt,
        status: deviceStatus(device.lastSeenAt, device.offAfterMinutes, now),
      })),
    },
    200,
    deviceStatusListSchema,
  );
}
