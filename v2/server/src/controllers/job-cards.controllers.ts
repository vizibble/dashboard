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

import { resolveContextChanges, withItemDefaults } from '@/lib/context/set-context';
import { ApiError, body, parse, sendData, uuidParam } from '@/lib/core/http';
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
        id: key.id,
        key: key.key,
        label: key.label,
        data_type: key.data_type === 'string' ? 'string' : 'number',
        value: latest.get(key.id) ?? null,
      })),
      rejects: (rejectsOf.get(card.id) ?? []).map(({ id, at, quantity, reason, operator, by }) => ({
        id,
        at,
        quantity,
        reason,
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

/** Turns card values into context changes; a key not on the template is refused. */
async function changesFor(
  card: { organisationId: string; deviceId: string; templateId: string },
  values: { key: string; value: string | number | null }[],
  at: (key: string) => Date,
) {
  const keys = await listDeviceContextKeysQuery(card.templateId);

  const incoming = await withItemDefaults(
    card.organisationId,
    keys,
    values.map((value) => ({ ...value, at: at(value.key) })),
  );

  const { changes, skipped } = resolveContextChanges(card.deviceId, keys, incoming);

  if (skipped.length > 0) {
    throw new ApiError(400, `Not context keys of this machine's template: ${skipped.join(', ')}.`);
  }

  return changes;
}

/**
 * What the machine's own panel sent since the last job ended (ending clears it) starts the new job
 * too, unless the form gave that detail. Values people typed earlier are not carried.
 */
async function withMachineValues(
  machine: { id: string; templateId: string },
  entered: ContextChangeValues[],
  startedAt: Date,
) {
  const [keys, inForce] = await Promise.all([
    listDeviceContextKeysQuery(machine.templateId),
    listContextAtQuery(machine.id, startedAt),
  ]);

  const isSet = (value: { valueText: string | null; valueNumber: number | null }) =>
    value.valueText !== null || value.valueNumber !== null;

  const fromMachine = inForce
    .filter(
      (row) =>
        row.source === 'device' &&
        row.key !== oeeContextKeys.rejected &&
        (row.value_text !== null || row.value_number !== null) &&
        keys.some((key) => key.id === row.definition_id) &&
        !entered.some((change) => change.definitionId === row.definition_id && isSet(change)),
    )
    .map((row) => ({
      deviceId: machine.id,
      definitionId: row.definition_id,
      at: startedAt,
      valueText: row.value_text,
      valueNumber: row.value_number,
    }));

  const carried = new Set(fromMachine.map((change) => change.definitionId));

  // An empty box on the form must not wipe what the machine sent.
  return { changes: entered.filter((change) => !carried.has(change.definitionId)), fromMachine };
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
    throw new ApiError(404, 'Machine not found.');
  }
  const startedAt = values.started_at ? new Date(values.started_at) : new Date();

  assertNotFuture(startedAt);

  const entered = await changesFor(
    { organisationId, deviceId: found.id, templateId: found.templateId },
    values.values,
    () => startedAt,
  );

  const { changes, fromMachine } = await withMachineValues(found, entered, startedAt);

  const id = crypto.randomUUID();

  await insertJobCardQuery(
    { id, deviceId: found.id, startedAt },
    changes,
    fromMachine,
    { organisationId, userId: currentUserId(req) },
    values.continues,
  );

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

  const changes = await changesFor(
    { organisationId, deviceId: card.device_id, templateId: card.template_id },
    values.values ?? [],
    (key) => at ?? lastAt.get(key) ?? card.started_at,
  );

  // Ending a job clears its details from the device, so the next job doesn't inherit them.
  // The speed stays: it describes the machine's counter until another item replaces it.
  const speed: string[] = [oeeContextKeys.idealRate, oeeContextKeys.countsPerUnit];

  const speedIds = new Set(
    (await listDeviceContextKeysQuery(card.template_id))
      .filter((key) => speed.includes(key.key))
      .map((key) => key.id),
  );

  const ends = endedAt && !card.ended_at;

  const keys = ends
    ? (await listDeviceContextKeysQuery(card.template_id)).filter((key) => !speed.includes(key.key))
    : [];

  const cleared = ends
    ? keys.map((key) => ({
        deviceId: card.device_id,
        definitionId: key.id,
        at: endedAt,
        valueText: null,
        valueNumber: null,
      }))
    : [];

  // A detail filled in after the job ended must not stay on the machine afterwards.
  const endedBefore = card.ended_at;

  const closing =
    endedBefore && endedAt === undefined
      ? changes
          .filter((change) => !history.some((row) => row.definition_id === change.definitionId))
          .filter((change) => !speedIds.has(change.definitionId))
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
  await insertJobRejectQuery({
    id: crypto.randomUUID(),
    jobCardId: card.id,
    at,
    quantity: values.quantity,
    reason: values.reason || null,
    // With one operator the job already says who.
    operator: names.size > 1 ? (values.operator ?? null) : null,
    createdBy: currentUserId(req),
  });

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
  res.status(204).end();
}
