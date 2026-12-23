import type { Request, Response } from 'express';

import { ApiError, body, parse, sendData, textParam, uuidParam } from '@/lib/core/http';
import {
  findLocationQuery,
  hasLocationChildrenQuery,
  hasLocationDevicesQuery,
  insertLocationQuery,
  listLocationsQuery,
  removeLocationQuery,
  updateLocationQuery,
} from '@/models/locations.models';
import { createLocationSchema, locationSchema, renameLocationSchema } from '@vizibble/shared/locations';

export async function listLocationsController(req: Request, res: Response) {
  const organisationId = textParam(req.params.organisationId, 'organisation id');

  return sendData(res, await listLocationsQuery(organisationId), 200, locationSchema.array());
}

export async function createLocationController(req: Request, res: Response) {
  const organisationId = textParam(req.params.organisationId, 'organisation id');

  const values = parse(createLocationSchema, body(req));

  if (values.parent_id) {
    const parent = await findLocationQuery(values.parent_id, organisationId);

    if (!parent) {
      throw new ApiError(400, 'Parent area not found');
    }
    if (!parent.can_have_children) {
      throw new ApiError(400, 'An area cannot contain sub-locations');
    }
  }

  const created = await insertLocationQuery({
    id: crypto.randomUUID(),
    organizationId: organisationId,
    parentId: values.parent_id ?? null,
    name: values.name,
    canHaveChildren: values.can_have_children,
  });

  return sendData(res, created, 201, locationSchema);
}

export async function getLocationController(req: Request, res: Response) {
  const organisationId = textParam(req.params.organisationId, 'organisation id');

  const id = uuidParam(req.params.locationId, 'location id');

  const location = await findLocationQuery(id, organisationId);

  if (!location) {
    throw new ApiError(404, 'Location not found');
  }

  return sendData(res, location, 200, locationSchema);
}

export async function updateLocationController(req: Request, res: Response) {
  const organisationId = textParam(req.params.organisationId, 'organisation id');

  const id = uuidParam(req.params.locationId, 'location id');

  const values = parse(renameLocationSchema, body(req));

  const updated = await updateLocationQuery(id, organisationId, {
    name: values.name,
  });

  if (!updated) {
    throw new ApiError(404, 'Location not found');
  }

  return sendData(res, updated, 200, locationSchema);
}

export async function deleteLocationController(req: Request, res: Response) {
  const organisationId = textParam(req.params.organisationId, 'organisation id');

  const id = uuidParam(req.params.locationId, 'location id');

  const existing = await findLocationQuery(id, organisationId);

  if (!existing) {
    throw new ApiError(404, 'Location not found');
  }
  if (await hasLocationChildrenQuery(id, organisationId)) {
    throw new ApiError(
      409,
      'Cannot delete an area that contains sub-locations. Delete or reassign the sub-locations first.',
    );
  }
  if (await hasLocationDevicesQuery(id, organisationId)) {
    throw new ApiError(409, 'Cannot delete a location while machines are assigned to it.');
  }
  const deleted = await removeLocationQuery(id, organisationId);

  if (!deleted) {
    throw new ApiError(404, 'Location not found');
  }

  return res.status(204).send();
}
