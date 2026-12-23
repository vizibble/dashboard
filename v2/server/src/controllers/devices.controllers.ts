import type { Request, Response } from 'express';

import { ApiError, body, parse, sendData, textParam, uuidParam } from '@/lib/core/http';
import { hashKey, newKey } from '@/lib/core/keys';
import {
  findDeviceQuery,
  insertDeviceQuery,
  listDeviceInputsQuery,
  listDevicesQuery,
  removeDeviceQuery,
  updateDeviceQuery,
} from '@/models/devices.models';
import { findLocationQuery } from '@/models/locations.models';
import { findTemplateQuery } from '@/models/templates.models';
import {
  createDeviceSchema,
  deviceDetailSchema,
  deviceSchema,
  deviceWithKeySchema,
  updateDeviceSchema,
} from '@vizibble/shared/devices';

function organisationParam(req: Request) {
  return textParam(req.params.organisationId, 'organisation id');
}

/** Devices can only live in leaf locations of their own organisation. */
async function assertLeafLocation(organisationId: string, locationId: string) {
  const location = await findLocationQuery(locationId, organisationId);

  if (!location) {
    throw new ApiError(400, 'The spot must belong to this organisation');
  }
  if (location.can_have_children) {
    throw new ApiError(400, 'Machines can only be assigned to spots');
  }
}

async function assertTemplate(organisationId: string, templateId: string) {
  if (!(await findTemplateQuery(templateId, organisationId))) {
    throw new ApiError(400, 'Template must belong to this organisation');
  }
}

async function deviceOrThrow(id: string, organisationId: string) {
  const row = await findDeviceQuery(id, organisationId);

  if (!row) {
    throw new ApiError(404, 'Machine not found');
  }

  return row;
}

export async function listDevicesController(req: Request, res: Response) {
  const { location_id: locationId, template_id: templateId } = req.query;

  return sendData(
    res,
    await listDevicesQuery(organisationParam(req), {
      locationId: typeof locationId === 'string' ? uuidParam(locationId, 'location id') : undefined,
      templateId: typeof templateId === 'string' ? uuidParam(templateId, 'template id') : undefined,
    }),
    200,
    deviceSchema.array(),
  );
}

export async function createDeviceController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const values = parse(createDeviceSchema, body(req));

  await assertLeafLocation(organisationId, values.location_id);
  await assertTemplate(organisationId, values.template_id);

  const deviceKey = newKey();

  const created = await insertDeviceQuery({
    id: crypto.randomUUID(),
    organizationId: organisationId,
    name: values.name,
    deletedAt: null,
    locationId: values.location_id,
    templateId: values.template_id,
    deviceKey: hashKey(deviceKey),
  });

  if (!created) {
    throw new Error('Failed to create machine');
  }

  return sendData(
    res,
    { ...(await deviceOrThrow(created.id, organisationId)), device_key: deviceKey },
    201,
    deviceWithKeySchema,
  );
}

export async function getDeviceController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const id = uuidParam(req.params.deviceId, 'machine id');

  const device = await deviceOrThrow(id, organisationId);

  return sendData(res, { ...device, inputs: await listDeviceInputsQuery(id) }, 200, deviceDetailSchema);
}

export async function updateDeviceController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const id = uuidParam(req.params.deviceId, 'machine id');

  const values = parse(updateDeviceSchema, body(req));

  const current = await deviceOrThrow(id, organisationId);

  if (values.location_id !== undefined) {
    await assertLeafLocation(organisationId, values.location_id);
  }
  if (values.template_id !== undefined && values.template_id !== current.template_id) {
    await assertTemplate(organisationId, values.template_id);
  }

  const patch: Parameters<typeof updateDeviceQuery>[2] = {};

  if (values.name !== undefined) {
    patch.name = values.name;
  }
  if (values.location_id !== undefined) {
    patch.locationId = values.location_id;
  }
  if (values.template_id !== undefined) {
    patch.templateId = values.template_id;
  }

  const updated = await updateDeviceQuery(id, organisationId, patch);

  if (!updated) {
    throw new ApiError(404, 'Machine not found');
  }

  return sendData(res, await deviceOrThrow(id, organisationId), 200, deviceSchema);
}

export async function deleteDeviceController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const id = uuidParam(req.params.deviceId, 'machine id');

  const deleted = await removeDeviceQuery(id, organisationId);

  if (!deleted) {
    throw new ApiError(404, 'Machine not found');
  }

  return res.status(204).send();
}

/** Hardware swap: the new board gets a new key; the old one stops working at once. */
export async function rotateDeviceKeyController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const id = uuidParam(req.params.deviceId, 'machine id');

  const current = await deviceOrThrow(id, organisationId);

  const deviceKey = newKey();

  await updateDeviceQuery(id, organisationId, { deviceKey: hashKey(deviceKey) });

  return sendData(res, { ...current, device_key: deviceKey }, 200, deviceWithKeySchema);
}
