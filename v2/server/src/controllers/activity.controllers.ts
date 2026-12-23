import type { Request, Response } from 'express';

import { deviceActivity } from '@/lib/activity/device-activity';
import { resolveTimeRange } from '@/lib/analytics/time-range';
import { assertRequired, enteredChanges } from '@/lib/context/set-context';
import { ApiError, body, parse, sendData, uuidParam } from '@/lib/core/http';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { currentUserId } from '@/middleware/require-user';
import { deleteStopQuery, findStopQuery, insertStopQuery, updateStopQuery } from '@/models/activity.models';
import { listDeviceContextKeysQuery } from '@/models/context.models';
import { findDeviceRowQuery } from '@/models/devices.models';
import { findCalendarQuery } from '@/models/organisation.models';
import {
  activityQuerySchema,
  activitySchema,
  createStopSchema,
  stopSchema,
  updateStopSchema,
  type CreateStopInput,
} from '@vizibble/shared/activity';

// Stops

type Existing = NonNullable<Awaited<ReturnType<typeof findStopQuery>>>;

/** The stop's values as changes, checked together with what the stop already has. */
async function checkedStop(
  organisationId: string,
  deviceId: string,
  stop: { startsAt: Date; endsAt: Date; note?: string | null },
  sent: CreateStopInput['values'],
  existing?: Existing,
) {
  if (stop.endsAt <= stop.startsAt) {
    throw new ApiError(400, 'The end must be after the start.');
  }
  const found = await findDeviceRowQuery(deviceId, organisationId);

  if (!found) {
    throw new ApiError(404, 'Device not found.');
  }
  const keys = await listDeviceContextKeysQuery(found.templateId, 'stop');

  const at = new Date();

  const changes = await enteredChanges(
    organisationId,
    deviceId,
    keys,
    sent.map((value) => ({ ...value, at })),
  );

  const held = existing?.values.map((value) => value.id) ?? [];

  assertRequired(keys, changes, held);
  if (held.length === 0 && !stop.note && !sent.some(({ value }) => value !== null)) {
    throw new ApiError(400, 'Say why it stopped.');
  }

  return changes;
}

export async function createStopController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const deviceId = uuidParam(req.params.deviceId, 'device id');

  const values = parse(createStopSchema, body(req));

  const stop = {
    startsAt: new Date(values.starts_at),
    endsAt: new Date(values.ends_at),
    note: values.note ?? null,
  };

  const changes = await checkedStop(organisationId, deviceId, stop, values.values);

  const id = crypto.randomUUID();

  await insertStopQuery(
    { id, organizationId: organisationId, deviceId, ...stop, createdBy: currentUserId(req) },
    changes,
  );

  return sendData(res, await findStopQuery(id, organisationId), 201, stopSchema);
}

export async function updateStopController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const id = uuidParam(req.params.stopId, 'stop id');

  const values = parse(updateStopSchema, body(req));

  const existing = await findStopQuery(id, organisationId);

  if (!existing) {
    throw new ApiError(404, 'Stop not found.');
  }
  const stop = {
    startsAt: values.starts_at ? new Date(values.starts_at) : existing.starts_at,
    endsAt: values.ends_at ? new Date(values.ends_at) : existing.ends_at,
    note: values.note === undefined ? existing.note : values.note,
  };

  const changes = await checkedStop(organisationId, existing.device_id, stop, values.values ?? [], existing);

  await updateStopQuery(id, organisationId, stop, changes);

  return sendData(res, await findStopQuery(id, organisationId), 200, stopSchema);
}

export async function deleteStopController(req: Request, res: Response) {
  if (!(await deleteStopQuery(uuidParam(req.params.stopId, 'stop id'), currentOrganisationId(req)))) {
    throw new ApiError(404, 'Stop not found.');
  }
  res.status(204).end();
}

/** Running / idle / off, stops, losses and OEE for one device over a dashboard-style period. */
export async function getActivityController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const query = parse(activityQuerySchema, req.query);

  const calendar = await findCalendarQuery(organisationId);

  const range = await resolveTimeRange(calendar, query.time_range, query.from, query.to);

  const activity = await deviceActivity(
    organisationId,
    uuidParam(req.params.deviceId, 'device id'),
    range,
    calendar.timezone,
  );

  return sendData(res, activity, 200, activitySchema);
}
