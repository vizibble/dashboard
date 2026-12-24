import type { Request, Response } from 'express';

import { setDeviceContext, toContextChange } from '@/lib/context/set-context';
import { ApiError, body, parse, sendData, uuidParam } from '@/lib/core/http';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { currentUserId } from '@/middleware/require-user';
import {
  listContextAtQuery,
  listContextChangesQuery,
  listDeviceContextKeysQuery,
} from '@/models/context.models';
import { findDeviceRowQuery } from '@/models/devices.models';
import { contextHistoryQuerySchema, deviceContextSchema, setContextSchema } from '@vizibble/shared/context';

const DAY = 86_400_000;

async function deviceOf(req: Request) {
  const found = await findDeviceRowQuery(
    uuidParam(req.params.deviceId, 'device id'),
    currentOrganisationId(req),
  );

  if (!found) {
    throw new ApiError(404, 'Device not found.');
  }

  return found;
}

/** The device's keys with their value now, and its changes from 7 days ago to 30 days ahead (planned). */
export async function getDeviceContextController(req: Request, res: Response) {
  const found = await deviceOf(req);

  const query = parse(contextHistoryQuerySchema, req.query);

  const now = new Date();

  const from = query.from ? new Date(query.from) : new Date(now.getTime() - 7 * DAY);

  const to = query.to ? new Date(query.to) : new Date(now.getTime() + 30 * DAY);

  const [keys, stop, reject, inForce, changes] = await Promise.all([
    listDeviceContextKeysQuery(found.templateId),
    listDeviceContextKeysQuery(found.templateId, 'stop'),
    listDeviceContextKeysQuery(found.templateId, 'reject'),
    listContextAtQuery(found.id, new Date(now.getTime() + 1)),
    listContextChangesQuery(found.id, from, to),
  ]);

  const byDefinition = new Map(inForce.map((row) => [row.definition_id, row]));

  return sendData(
    res,
    {
      current: keys.map((key) => {
        const row = byDefinition.get(key.id);

        return {
          ...key,
          value: row ? (row.value_text ?? row.value_number) : null,
          since: row?.at ?? null,
        };
      }),
      changes: changes.map(toContextChange),
      stop,
      reject,
    },
    200,
    deviceContextSchema,
  );
}

export async function setDeviceContextController(req: Request, res: Response) {
  const found = await deviceOf(req);

  const values = parse(setContextSchema, body(req));

  const at = values.at ? new Date(values.at) : new Date();

  const { skipped } = await setDeviceContext(
    found,
    values.values.map((value) => ({ ...value, at })),
    { source: 'user', userId: currentUserId(req) },
  );

  if (skipped.length > 0) {
    throw new ApiError(400, `Not context keys of this device's template: ${skipped.join(', ')}.`);
  }

  return getDeviceContextController(req, res);
}
