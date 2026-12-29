import {
  createOptionSchema,
  listOptionSchema,
  pickListSchema,
  saveOptionSchema,
} from '@vizibble/shared/lists';
import type { Request, Response } from 'express';
import type { z } from 'zod';

import { matchLists, resolveContextChanges } from '@/lib/context/set-context';
import { ApiError, body, isUniqueViolation, parse, sendData, uuidParam } from '@/lib/core/http';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { listContextKeysQuery } from '@/models/context.models';
import {
  deleteOptionQuery,
  findOptionQuery,
  insertOptionQuery,
  listOptionsQuery,
  listUsedListIdsQuery,
  updateOptionQuery,
} from '@/models/lists.models';

const duplicate = (name: string) => new ApiError(409, `"${name}" is already in the list.`);

type SaveOptionValues = z.output<typeof saveOptionSchema>;

type ContextKeys = Awaited<ReturnType<typeof listContextKeysQuery>>;

/** The values of an entry, checked against the keys its list fills. */
async function entryValues(
  organisationId: string,
  keys: ContextKeys,
  listId: string,
  sent: SaveOptionValues['values'],
) {
  const fills = keys.filter((key) => key.filled_by === listId);

  const named = await matchLists(organisationId, fills, sent, true);

  const at = new Date();

  const { changes, skipped } = resolveContextChanges(
    '',
    fills,
    named.map((value) => ({ ...value, at })),
  );

  if (skipped.length > 0) {
    throw new ApiError(400, `This list can't set: ${skipped.join(', ')}.`);
  }

  return changes.map(({ definitionId, valueText, valueNumber }) => ({
    parameterId: definitionId,
    valueText,
    valueNumber,
  }));
}

export async function getListsController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const [keys, options, used] = await Promise.all([
    listContextKeysQuery(organisationId),
    listOptionsQuery(organisationId),
    listUsedListIdsQuery(organisationId),
  ]);

  const lists = keys
    .filter((key) => key.uses_list)
    .map((list) => ({
      parameter_id: list.id,
      key: list.key,
      label: list.label,
      recorded_on: list.recorded_on,
      in_use: used.has(list.id),
      fills: keys.filter((key) => key.filled_by === list.id),
      options: options.filter((option) => option.parameter_id === list.id),
    }));

  return sendData(res, lists, 200, pickListSchema.array());
}

export async function createOptionController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const values = parse(createOptionSchema, body(req));

  const keys = await listContextKeysQuery(organisationId);

  if (!keys.some((key) => key.uses_list && key.id === values.parameter_id)) {
    throw new ApiError(404, 'List not found.');
  }
  const created = await insertOptionQuery(
    {
      id: crypto.randomUUID(),
      organizationId: organisationId,
      parameterId: values.parameter_id,
      name: values.name,
    },
    await entryValues(organisationId, keys, values.parameter_id, values.values),
  );

  if (!created) {
    throw duplicate(values.name);
  }

  return sendData(res, { ...created, values: values.values }, 201, listOptionSchema);
}

export async function updateOptionController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const id = uuidParam(req.params.optionId, 'entry id');

  const values = parse(saveOptionSchema, body(req));

  const current = await findOptionQuery(id, organisationId);

  if (!current) {
    throw new ApiError(404, 'Entry not found.');
  }
  const filled = await entryValues(
    organisationId,
    await listContextKeysQuery(organisationId),
    current.parameter_id,
    values.values,
  );

  try {
    const row = await updateOptionQuery(id, organisationId, values.name, filled);

    if (!row) {
      throw new ApiError(404, 'Entry not found.');
    }

    return sendData(res, { ...row, values: values.values }, 200, listOptionSchema);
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
