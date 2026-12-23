import {
  createOptionSchema,
  listOptionSchema,
  pickListSchema,
  saveOptionSchema,
} from '@vizibble/shared/lists';
import type { Request, Response } from 'express';

import { ApiError, body, isUniqueViolation, parse, sendData, uuidParam } from '@/lib/core/http';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { listContextCatalogueQuery } from '@/models/context.models';
import {
  deleteOptionQuery,
  insertOptionQuery,
  listOptionsQuery,
  updateOptionQuery,
} from '@/models/lists.models';

/** Every text job detail has a list. */
const textKeys = async (organisationId: string) =>
  (await listContextCatalogueQuery(organisationId)).filter((key) => key.data_type === 'string');

const duplicate = (name: string) => new ApiError(409, `"${name}" is already in the list.`);

export async function getListsController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const [keys, options] = await Promise.all([textKeys(organisationId), listOptionsQuery(organisationId)]);

  const lists = keys.map((key) => ({
    parameter_id: key.id,
    key: key.key,
    label: key.label,
    options: options.filter((option) => option.parameter_id === key.id),
  }));

  return sendData(res, lists, 200, pickListSchema.array());
}

export async function createOptionController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const values = parse(createOptionSchema, body(req));

  const keys = await textKeys(organisationId);

  if (!keys.some((key) => key.id === values.parameter_id)) {
    throw new ApiError(404, 'List not found.');
  }
  const created = await insertOptionQuery({
    id: crypto.randomUUID(),
    organizationId: organisationId,
    parameterId: values.parameter_id,
    name: values.name,
    idealRate: values.ideal_rate ?? null,
    countsPerUnit: values.counts_per_unit ?? null,
  });

  if (!created) {
    throw duplicate(values.name);
  }

  return sendData(res, created, 201, listOptionSchema);
}

export async function updateOptionController(req: Request, res: Response) {
  const values = parse(saveOptionSchema, body(req));

  try {
    const row = await updateOptionQuery(
      uuidParam(req.params.optionId, 'entry id'),
      currentOrganisationId(req),
      {
        name: values.name,
        idealRate: values.ideal_rate ?? null,
        countsPerUnit: values.counts_per_unit ?? null,
      },
    );

    if (!row) {
      throw new ApiError(404, 'Entry not found.');
    }

    return sendData(res, row, 200, listOptionSchema);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw duplicate(values.name);
    }
    throw error;
  }
}

export async function deleteOptionController(req: Request, res: Response) {
  if (!(await deleteOptionQuery(uuidParam(req.params.optionId, 'entry id'), currentOrganisationId(req)))) {
    throw new ApiError(404, 'Entry not found.');
  }
  res.status(204).end();
}
