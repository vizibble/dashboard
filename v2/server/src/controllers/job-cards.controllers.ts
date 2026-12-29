import { oeeContextKeys } from '@vizibble/shared/context';
import {
  createJobCardSchema,
  createRejectSchema,
  jobCardSchema,
  updateJobCardSchema,
  type JobCard,
} from '@vizibble/shared/job-cards';
import type { Request, Response } from 'express';
import { z } from 'zod';

import { assertRequired, enteredChanges } from '@/lib/context/set-context';
import { ApiError, body, parse, sendData, uuidParam } from '@/lib/core/http';
import { recalculateFromJob } from '@/lib/telemetry/recalculate';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { currentUserId } from '@/middleware/require-user';
import {
  listContextAtQuery,
  listDeviceContextKeysQuery,
  type ContextChangeValues,
} from '@/models/context.models';
import { findDeviceRowQuery } from '@/models/devices.models';
import {
  deleteJobCardQuery,
  deleteJobRejectQuery,
  findJobCardQuery,
  insertJobCardQuery,
  insertJobRejectQuery,
  listJobCardChangesQuery,
  listJobCardsQuery,
  listJobRejectsQuery,
  updateJobCardQuery,
} from '@/models/job-cards.models';

type CardRow = Awaited<ReturnType<typeof listJobCardsQuery>>[number];

const listQuerySchema = z.object({ device_id: z.string().optional() });

/** Cards with every key of their device's template, its latest value in the job, and what happened. */
async function withValues(cards: CardRow[]): Promise<JobCard[]> {
  const templateIds = [...new Set(cards.map((card) => card.template_id))];

  const cardIds = cards.map((card) => card.id);

  const [keyLists, changes, rejects] = await Promise.all([
    Promise.all(templateIds.map((templateId) => listDeviceContextKeysQuery(templateId))),
    listJobCardChangesQuery(cardIds),
    listJobRejectsQuery(cardIds),
  ]);

  const keysOf = new Map(templateIds.map((templateId, index) => [templateId, keyLists[index] ?? []]));

  const changesOf = Map.groupBy(changes, (row) => row.card_id);

  const rejectsOf = Map.groupBy(rejects, (row) => row.card_id);

  return cards.map(({ template_id: templateId, ...card }) => {
    const rows = changesOf.get(card.id) ?? [];

    // Rows are oldest first, so the last one of each key wins.
    const latest = new Map(rows.map((row) => [row.definition_id, row.value_text ?? row.value_number]));

    return {
      ...card,
      values: (keysOf.get(templateId) ?? []).map((key) => ({
        ...key,
        data_type: key.data_type === 'string' ? 'string' : 'number',
        value: latest.get(key.id) ?? null,
      })),
      rejects: (rejectsOf.get(card.id) ?? []).map(({ id, at, quantity, values, operator, by }) => ({
        id,
        at,
        quantity,
        values,
        operator,
        by,
      })),
      changes: rows.map((row) => ({
        key: row.key,
        label: row.label,
        value: row.value_text ?? row.value_number,
        at: row.at,
        by: row.source === 'device' ? null : (row.set_by ?? 'Someone'),
      })),
    };
  });
}

type Keys = Awaited<ReturnType<typeof listDeviceContextKeysQuery>>;

/**
 * What the device's own panel sent since the last job ended (ending clears it) starts the new job
 * too, unless the form gave that detail. Values people typed earlier are not carried.
 */
async function withDeviceValues(
  device: { id: string },
  keys: Keys,
  entered: ContextChangeValues[],
  startedAt: Date,
) {
  const inForce = await listContextAtQuery(device.id, startedAt);

  const isSet = (value: { valueText: string | null; valueNumber: number | null }) =>
    value.valueText !== null || value.valueNumber !== null;

  const fromDevice = inForce
    .filter(
      (row) =>
        row.source === 'device' &&
        row.key !== oeeContextKeys.rejected &&
        (row.value_text !== null || row.value_number !== null) &&
        keys.some((key) => key.id === row.definition_id) &&
        !entered.some((change) => change.definitionId === row.definition_id && isSet(change)),
    )
    .map((row) => ({
      deviceId: device.id,
      definitionId: row.definition_id,
      at: startedAt,
      valueText: row.value_text,
      valueNumber: row.value_number,
    }));

  const carried = new Set(fromDevice.map((change) => change.definitionId));

  // An empty box on the form must not wipe what the device sent.
  return { changes: entered.filter((change) => !carried.has(change.definitionId)), fromDevice };
}

async function sendCard(res: Response, id: string, organisationId: string, status: number) {
  const card = await findJobCardQuery(id, organisationId);

  if (!card) {
    throw new ApiError(404, 'Job card not found.');
  }
  const [result] = await withValues([card]);

  return sendData(res, result, status, jobCardSchema);
}

export async function listJobCardsController(req: Request, res: Response) {
  const { device_id: deviceId } = parse(listQuerySchema, req.query);

  const cards = await listJobCardsQuery(currentOrganisationId(req), deviceId);

  return sendData(res, await withValues(cards), 200, jobCardSchema.array());
}

/** A minute of slack for phones whose clock runs ahead. */
function assertNotFuture(at: Date) {
  if (at.getTime() > Date.now() + 60_000) {
    throw new ApiError(400, 'The time cannot be in the future.');
  }
}

export async function createJobCardController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const values = parse(createJobCardSchema, body(req));

  const found = await findDeviceRowQuery(values.device_id, organisationId);

  if (!found) {
    throw new ApiError(404, 'Device not found.');
  }
  const startedAt = values.started_at ? new Date(values.started_at) : new Date();

  assertNotFuture(startedAt);

  const keys = await listDeviceContextKeysQuery(found.templateId);

  // A job carried on may have names that have left their list since.
  const entered = await enteredChanges(
    organisationId,
    found.id,
    keys,
    values.values.map((value) => ({ ...value, at: startedAt })),
    !values.continues,
  );

  const { changes, fromDevice } = await withDeviceValues(found, keys, entered, startedAt);

  // The old device is already stopped, and may not have asked for the same details.
  if (!values.continues) {
    assertRequired(keys, [...changes, ...fromDevice]);
  }

  const id = crypto.randomUUID();

  await insertJobCardQuery(
    { id, deviceId: found.id, startedAt },
    changes,
    fromDevice,
    { organisationId, userId: currentUserId(req) },
    values.continues,
  );
  await recalculateFromJob(found, [startedAt]);

  return sendCard(res, id, organisationId, 201);
}

export async function updateJobCardController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const id = uuidParam(req.params.jobCardId, 'job card id');

  const values = parse(updateJobCardSchema, body(req));

  const card = await findJobCardQuery(id, organisationId);

  if (!card) {
    throw new ApiError(404, 'Job card not found.');
  }
  const endedAt = typeof values.ended_at === 'string' ? new Date(values.ended_at) : values.ended_at;

  const startedAt = values.started_at ? new Date(values.started_at) : undefined;

  for (const time of [startedAt, endedAt]) {
    if (time) {
      assertNotFuture(time);
    }
  }
  const at = values.at ? new Date(values.at) : undefined;

  if (at && (at < card.started_at || at.getTime() > Date.now() || (card.ended_at && at >= card.ended_at))) {
    throw new ApiError(400, 'The time must be during the job.');
  }
  // A correction replaces the last thing entered for that key; a key never set belongs to the start.
  const history = at ? [] : await listJobCardChangesQuery([card.id]);

  const lastAt = new Map(history.map((row) => [row.key, row.at]));

  const keys = await listDeviceContextKeysQuery(card.template_id);

  const changes = await enteredChanges(
    organisationId,
    card.device_id,
    keys,
    (values.values ?? []).map((value) => ({
      ...value,
      at: at ?? lastAt.get(value.key) ?? card.started_at,
    })),
  );

  // Only what is being changed: a detail made required later must not block an older job.
  assertRequired(
    keys.filter((key) => changes.some((change) => change.definitionId === key.id)),
    changes,
  );

  // Ending a job clears its details from the device, so the next job doesn't inherit them.
  const clearable = keys.filter((key) => !key.outlasts_job);

  const cleared =
    endedAt && !card.ended_at
      ? clearable.map((key) => ({
          deviceId: card.device_id,
          definitionId: key.id,
          at: endedAt,
          valueText: null,
          valueNumber: null,
        }))
      : [];

  // A detail filled in after the job ended must not stay on the device afterwards.
  const endedBefore = card.ended_at;

  const closing =
    endedBefore && endedAt === undefined
      ? changes
          .filter((change) => !history.some((row) => row.definition_id === change.definitionId))
          .filter((change) => clearable.some((key) => key.id === change.definitionId))
          .map((change) => ({ ...change, at: endedBefore, valueText: null, valueNumber: null }))
      : [];

  await updateJobCardQuery(
    card,
    {
      endedAt,
      startedAt,
      paused: values.paused,
      remaining: values.remaining,
      changes: at ? [] : changes,
      added: at ? changes : [],
      cleared,
      closing,
    },
    { organisationId, userId: currentUserId(req) },
  );
  await recalculateFromJob({ id: card.device_id, templateId: card.template_id }, [
    ...changes.map((change) => change.at),
    startedAt,
    startedAt && card.started_at,
    endedAt,
    endedAt !== undefined && card.ended_at,
  ]);

  return sendCard(res, id, organisationId, 200);
}

async function cardOfRequest(req: Request) {
  const card = await findJobCardQuery(
    uuidParam(req.params.jobCardId, 'job card id'),
    currentOrganisationId(req),
  );

  if (!card) {
    throw new ApiError(404, 'Job card not found.');
  }

  return card;
}

export async function createRejectController(req: Request, res: Response) {
  const values = parse(createRejectSchema, body(req));

  const card = await cardOfRequest(req);

  const at = values.at ? new Date(values.at) : new Date();

  if (at < card.started_at || at.getTime() > Date.now()) {
    throw new ApiError(400, 'The time must be after the job started and not in the future.');
  }
  const names = new Set(
    (await listJobCardChangesQuery([card.id])).flatMap((row) =>
      row.key === 'operator' && row.value_text !== null ? [row.value_text] : [],
    ),
  );

  if (values.operator && !names.has(values.operator)) {
    throw new ApiError(400, 'Choose an operator who worked on this job.');
  }
  const keys = await listDeviceContextKeysQuery(card.template_id, 'reject');

  const changes = await enteredChanges(
    currentOrganisationId(req),
    card.device_id,
    keys,
    values.values.map((value) => ({ ...value, at })),
  );

  assertRequired(keys, changes);
  await insertJobRejectQuery(
    {
      id: crypto.randomUUID(),
      jobCardId: card.id,
      at,
      quantity: values.quantity,
      // With one operator the job already says who.
      operator: names.size > 1 ? (values.operator ?? null) : null,
      createdBy: currentUserId(req),
    },
    changes,
  );

  return sendCard(res, card.id, currentOrganisationId(req), 201);
}

export async function deleteRejectController(req: Request, res: Response) {
  const card = await cardOfRequest(req);

  if (!(await deleteJobRejectQuery(uuidParam(req.params.rejectId, 'entry id'), card.id))) {
    throw new ApiError(404, 'Entry not found.');
  }

  return sendCard(res, card.id, currentOrganisationId(req), 200);
}

export async function deleteJobCardController(req: Request, res: Response) {
  const card = await findJobCardQuery(
    uuidParam(req.params.jobCardId, 'job card id'),
    currentOrganisationId(req),
  );

  if (!card) {
    throw new ApiError(404, 'Job card not found.');
  }
  await deleteJobCardQuery(card);
  await recalculateFromJob({ id: card.device_id, templateId: card.template_id }, [card.started_at]);
  res.status(204).end();
}
