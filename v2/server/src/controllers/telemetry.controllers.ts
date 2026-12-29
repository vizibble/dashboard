import type { Request, Response } from 'express';

import { enqueueInstantAlertCheck } from '@/lib/alerts/alert-schedule';
import { setDeviceContext } from '@/lib/context/set-context';
import { ApiError, body, parse, sendData } from '@/lib/core/http';
import { hashKey } from '@/lib/core/keys';
import { logger } from '@/lib/core/logger';
import { notifyTelemetry } from '@/lib/dashboards/dashboards-realtime';
import { calculateNewReadings } from '@/lib/telemetry/recalculate';
import { latestInputs, routeReadings, splitEntries } from '@/lib/telemetry/route-readings';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { listDeviceContextKeysQuery } from '@/models/context.models';
import {
  findDeviceByKeyHashQuery,
  listDeviceInputsQuery,
  touchDeviceInputsQuery,
} from '@/models/devices.models';
import { insertReadingsQuery, listOrganisationTelemetryQuery } from '@/models/telemetry.models';
import { listTemplateParametersOfKindQuery } from '@/models/templates.models';
import {
  ingestTelemetryResultSchema,
  ingestTelemetrySchema,
  telemetryQuerySchema,
  telemetryReadingSchema,
} from '@vizibble/shared/telemetry';

export async function ingestTelemetryController(req: Request, res: Response) {
  const entries = parse(ingestTelemetrySchema, body(req));

  const deviceKey = req.get('x-device-key');

  if (!deviceKey || deviceKey.length > 256) {
    throw new ApiError(401, 'Valid x-device-key header required.');
  }

  const device = await findDeviceByKeyHashQuery(hashKey(deviceKey));

  if (!device) {
    throw new ApiError(401, 'Invalid device key.');
  }

  // The key belongs to one device, so only that device's template is needed for type checks.
  const [metrics, contextKeys] = await Promise.all([
    listTemplateParametersOfKindQuery(device.templateId, 'reading'),
    listDeviceContextKeysQuery(device.templateId),
  ]);

  const metricTypes = new Map([
    [device.id, new Map(metrics.map((metric) => [metric.key, metric.data_type]))],
  ]);

  const { readings, context, skippedContext } = splitEntries(
    entries,
    new Set(contextKeys.map((parameter) => parameter.key)),
  );

  const { byDevice, skipped, problems } = routeReadings(readings, {
    deviceId: device.id,
    metricTypes,
  });

  // Unusable readings are accepted and dropped: refusing them would block the device's offline backlog.
  const rows = byDevice.get(device.id) ?? [];

  if (rows.length > 0) {
    await insertReadingsQuery(device.id, rows);
  }
  const known = (await listDeviceInputsQuery(device.id)).map((input) => input.name);

  await touchDeviceInputsQuery(
    latestInputs(readings, problems, known).map((input) => ({
      ...input,
      organizationId: device.organizationId,
      deviceId: device.id,
    })),
  );

  // Context changes (operator, grade…) sent with the readings.
  if (context.length > 0) {
    const result = await setDeviceContext(device, context, { source: 'device', userId: null });

    skippedContext.push(...result.skipped);
  }
  // After the context, which some of them are worked out with.
  await calculateNewReadings(
    device,
    rows.map((row) => new Date(row.timestamp).getTime()),
  );
  if (rows.length > 0) {
    notifyTelemetry(device.organizationId, device.id);
  }
  // Readings are stored either way; an unavailable queue must not fail ingestion.
  enqueueInstantAlertCheck(device.organizationId).catch((error: unknown) =>
    logger.error('Could not queue an instant alert check', { error }),
  );

  return sendData(
    res,
    { accepted: readings.length - skipped, skipped, skipped_context: skippedContext },
    202,
    ingestTelemetryResultSchema,
  );
}

export async function listTelemetryController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const query = parse(telemetryQuerySchema, req.query);

  const rows = await listOrganisationTelemetryQuery(organisationId, {
    deviceId: query.device_id,
    metricKey: query.metric_key,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
    limit: query.limit,
  });

  return sendData(res, rows, 200, telemetryReadingSchema.array());
}
