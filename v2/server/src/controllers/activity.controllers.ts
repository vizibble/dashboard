import type { Request, Response } from 'express';

import { deviceActivity } from '@/lib/activity/device-activity';
import { resolveTimeRange } from '@/lib/analytics/time-range';
import { ApiError, body, parse, sendData, textParam, uuidParam } from '@/lib/core/http';
import { currentUserId } from '@/middleware/require-user';
import {
  countStopsWithReasonQuery,
  deleteStopQuery,
  deleteStopReasonQuery,
  findStopQuery,
  findStopReasonQuery,
  insertStopQuery,
  insertStopReasonQuery,
  listStopReasonsQuery,
  updateStopQuery,
  updateStopReasonQuery,
} from '@/models/activity.models';
import { findDeviceRowQuery } from '@/models/devices.models';
import { findCalendarQuery } from '@/models/organisation.models';
import {
  activityQuerySchema,
  activitySchema,
  createStopReasonSchema,
  createStopSchema,
  stopReasonSchema,
  stopSchema,
  updateStopReasonSchema,
  updateStopSchema,
} from '@vizibble/shared/activity';

const organisationParam = (req: Request) => textParam(req.params.organisationId, 'organisation id');

const isUniqueViolation = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';

// Stop reasons

export async function listStopReasonsController(req: Request, res: Response) {
  return sendData(res, await listStopReasonsQuery(organisationParam(req)), 200, stopReasonSchema.array());
}

export async function createStopReasonController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const values = parse(createStopReasonSchema, body(req));

  const created = await insertStopReasonQuery({
    id: crypto.randomUUID(),
    organizationId: organisationId,
    ...values,
  });

  if (!created) {
    throw new ApiError(409, `A stop reason called "${values.name}" already exists`);
  }

  return sendData(res, created, 201, stopReasonSchema);
}

export async function updateStopReasonController(req: Request, res: Response) {
  const values = parse(updateStopReasonSchema, body(req));

  try {
    const row = await updateStopReasonQuery(
      uuidParam(req.params.reasonId, 'stop reason id'),
      organisationParam(req),
      values,
    );

    if (!row) {
      throw new ApiError(404, 'Stop reason not found');
    }

    return sendData(res, row, 200, stopReasonSchema);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, `A stop reason called "${values.name}" already exists`);
    }
    throw error;
  }
}

export async function deleteStopReasonController(req: Request, res: Response) {
  const id = uuidParam(req.params.reasonId, 'stop reason id');

  if ((await countStopsWithReasonQuery(id, organisationParam(req))) > 0) {
    throw new ApiError(409, 'This reason is used by recorded stops. Rename it instead.');
  }
  if (!(await deleteStopReasonQuery(id, organisationParam(req)))) {
    throw new ApiError(404, 'Stop reason not found');
  }
  res.status(204).end();
}

// Stops

async function checkedStop(organisationId: string, stop: { reasonId: string; startsAt: Date; endsAt: Date }) {
  if (stop.endsAt <= stop.startsAt) {
    throw new ApiError(400, 'The end must be after the start');
  }
  if (!(await findStopReasonQuery(stop.reasonId, organisationId))) {
    throw new ApiError(400, 'Stop reason not found');
  }
}

export async function createStopController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const deviceId = uuidParam(req.params.deviceId, 'machine id');

  const values = parse(createStopSchema, body(req));

  if (!(await findDeviceRowQuery(deviceId, organisationId))) {
    throw new ApiError(404, 'Machine not found');
  }
  const stop = {
    reasonId: values.reason_id,
    startsAt: new Date(values.starts_at),
    endsAt: new Date(values.ends_at),
  };

  await checkedStop(organisationId, stop);

  const id = crypto.randomUUID();

  await insertStopQuery({
    id,
    organizationId: organisationId,
    deviceId,
    ...stop,
    note: values.note ?? null,
    createdBy: currentUserId(req),
  });

  return sendData(res, await findStopQuery(id, organisationId), 201, stopSchema);
}

export async function updateStopController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const id = uuidParam(req.params.stopId, 'stop id');

  const values = parse(updateStopSchema, body(req));

  const existing = await findStopQuery(id, organisationId);

  if (!existing) {
    throw new ApiError(404, 'Stop not found');
  }
  const stop = {
    reasonId: values.reason_id ?? existing.reason_id,
    startsAt: values.starts_at ? new Date(values.starts_at) : existing.starts_at,
    endsAt: values.ends_at ? new Date(values.ends_at) : existing.ends_at,
  };

  await checkedStop(organisationId, stop);
  await updateStopQuery(id, organisationId, { ...stop, note: values.note });

  return sendData(res, await findStopQuery(id, organisationId), 200, stopSchema);
}

export async function deleteStopController(req: Request, res: Response) {
  if (!(await deleteStopQuery(uuidParam(req.params.stopId, 'stop id'), organisationParam(req)))) {
    throw new ApiError(404, 'Stop not found');
  }
  res.status(204).end();
}

/** Running / idle / off, stops, losses and OEE for one device over a dashboard-style period. */
export async function getActivityController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const query = parse(activityQuerySchema, req.query);

  const calendar = await findCalendarQuery(organisationId);

  const range = await resolveTimeRange(calendar, query.time_range, query.from, query.to);

  const activity = await deviceActivity(
    organisationId,
    uuidParam(req.params.deviceId, 'machine id'),
    range,
    calendar.timezone,
  );

  return sendData(res, activity, 200, activitySchema);
}
