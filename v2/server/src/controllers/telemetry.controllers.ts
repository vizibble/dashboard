import type { Request, Response } from 'express';

import { enqueueInstantAlertCheck } from '@/lib/alerts/alert-schedule';
import { setDeviceContext } from '@/lib/context/set-context';
import { ApiError, body, parse, sendData, textParam } from '@/lib/core/http';
import { hashKey } from '@/lib/core/keys';
import { notifyTelemetry } from '@/lib/dashboards/dashboards-realtime';
import { latestInputs, routeReadings, withCalculated } from '@/lib/telemetry/route-readings';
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
  const values = parse(ingestTelemetrySchema, body(req));

  const deviceKey = req.get('x-device-key');

  if (!deviceKey || deviceKey.length > 256) {
    throw new ApiError(401, 'Valid x-device-key header required');
  }

  const device = await findDeviceByKeyHashQuery(hashKey(deviceKey));

  if (!device) {
    throw new ApiError(401, 'Invalid machine key');
  }

  // The key belongs to one device, so only that device's template is needed for type checks.
  const [metrics, calculated] = await Promise.all([
    listTemplateParametersOfKindQuery(device.templateId, 'reading'),
    listTemplateParametersOfKindQuery(device.templateId, 'calculated'),
  ]);

  const metricTypes = new Map([
    [device.id, new Map(metrics.map((metric) => [metric.key, metric.data_type]))],
  ]);

  const { byDevice, skipped, problems } = routeReadings(values.readings, {
    deviceId: device.id,
    metricTypes,
  });

  // Unusable readings are accepted and dropped: refusing them would block the device's offline backlog.
  for (const [deviceId, rows] of byDevice) {
    await insertReadingsQuery(deviceId, withCalculated(rows, calculated));
    notifyTelemetry(device.organizationId, deviceId);
  }
  const known = (await listDeviceInputsQuery(device.id)).map((input) => input.name);

  await touchDeviceInputsQuery(
    latestInputs(values.readings, problems, known).map((input) => ({
      ...input,
      organizationId: device.organizationId,
      deviceId: device.id,
    })),
  );
  // Readings are stored either way; an unavailable queue must not fail ingestion.
  enqueueInstantAlertCheck(device.organizationId).catch((error: unknown) =>
    console.error('[alerts] could not queue an instant check', error),
  );

  // Context changes (operator, grade…) sent with the readings; `timestamp` defaults to now.
  const context = await setDeviceContext(
    device,
    values.context.map((change) => ({
      key: change.key,
      value: change.value,
      at: change.timestamp ? new Date(change.timestamp) : new Date(),
    })),
    { source: 'device', userId: null },
  );

  return sendData(
    res,
    { accepted: values.readings.length - skipped, skipped, skipped_context: context.skipped },
    202,
    ingestTelemetryResultSchema,
  );
}

export async function listTelemetryController(req: Request, res: Response) {
  const organisationId = textParam(req.params.organisationId, 'organisation id');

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
