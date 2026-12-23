import { entryKeys } from '@vizibble/shared/context';
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { device, deviceContext, jobCard, jobReject, parameter, user } from '@/db/schema';
import { setContextQuery, type ContextChangeValues, type Executor } from '@/models/context.models';
import { entryValuesColumn, setEntryValuesQuery, textOf } from '@/models/entries.models';

const cardColumns = {
  id: jobCard.id,
  device_id: jobCard.deviceId,
  device_name: device.name,
  started_at: jobCard.startedAt,
  ended_at: jobCard.endedAt,
  created_by: user.name,
  paused: sql<boolean>`${jobCard.status} = 'paused'`,
  remaining: jobCard.remaining,
  template_id: device.templateId,
};

function selectCards() {
  return db
    .select(cardColumns)
    .from(jobCard)
    .innerJoin(device, eq(jobCard.deviceId, device.id))
    .leftJoin(user, eq(jobCard.createdBy, user.id));
}

/** Newest first; running jobs first among them. */
export function listJobCardsQuery(organisationId: string, deviceId?: string) {
  return selectCards()
    .where(
      and(eq(jobCard.organizationId, organisationId), deviceId ? eq(jobCard.deviceId, deviceId) : undefined),
    )
    .orderBy(sql`${jobCard.endedAt} is null desc`, desc(jobCard.startedAt))
    .limit(200);
}

export async function findJobCardQuery(id: string, organisationId: string) {
  const [row] = await selectCards().where(
    and(eq(jobCard.id, id), eq(jobCard.organizationId, organisationId)),
  );

  return row;
}

/** Context rows of the card's device from its start to its end. */
const duringCard = () =>
  and(
    eq(deviceContext.deviceId, jobCard.deviceId),
    gte(deviceContext.at, jobCard.startedAt),
    or(isNull(jobCard.endedAt), lt(deviceContext.at, jobCard.endedAt)),
  );

/** What was set during each card, oldest first. */
export function listJobCardChangesQuery(cardIds: string[]) {
  if (cardIds.length === 0) {
    return Promise.resolve([]);
  }

  return db
    .select({
      card_id: jobCard.id,
      definition_id: deviceContext.parameterId,
      key: parameter.key,
      label: parameter.label,
      at: deviceContext.at,
      value_text: deviceContext.valueText,
      value_number: deviceContext.valueNumber,
      source: deviceContext.source,
      set_by: user.name,
    })
    .from(jobCard)
    .innerJoin(deviceContext, duringCard())
    .innerJoin(parameter, eq(deviceContext.parameterId, parameter.id))
    .leftJoin(user, eq(deviceContext.setBy, user.id))
    .where(inArray(jobCard.id, cardIds))
    .orderBy(asc(deviceContext.at));
}

export function listJobRejectsQuery(cardIds: string[]) {
  if (cardIds.length === 0) {
    return Promise.resolve([]);
  }

  return db
    .select({
      card_id: jobReject.jobCardId,
      id: jobReject.id,
      at: jobReject.at,
      quantity: jobReject.quantity,
      values: entryValuesColumn('reject'),
      operator: jobReject.operator,
      by: user.name,
    })
    .from(jobReject)
    .leftJoin(user, eq(jobReject.createdBy, user.id))
    .where(inArray(jobReject.jobCardId, cardIds))
    .orderBy(asc(jobReject.at));
}

export function insertJobRejectQuery(reject: typeof jobReject.$inferInsert, values: ContextChangeValues[]) {
  return db.transaction(async (tx) => {
    await tx.insert(jobReject).values(reject);
    await setEntryValuesQuery({ rejectId: reject.id }, values, tx);
  });
}

export async function deleteJobRejectQuery(id: string, jobCardId: string) {
  const [row] = await db
    .delete(jobReject)
    .where(and(eq(jobReject.id, id), eq(jobReject.jobCardId, jobCardId)))
    .returning({ id: jobReject.id });

  return row;
}

type Writer = { organisationId: string; userId: string };

export function insertJobCardQuery(
  card: { id: string; deviceId: string; startedAt: Date },
  changes: ContextChangeValues[],
  fromDevice: ContextChangeValues[],
  by: Writer,
  continues?: string,
) {
  return db.transaction(async (tx) => {
    await tx.insert(jobCard).values({ ...card, organizationId: by.organisationId, createdBy: by.userId });
    if (continues) {
      await tx
        .update(jobCard)
        .set({ status: 'ended' })
        .where(
          and(
            eq(jobCard.id, continues),
            eq(jobCard.organizationId, by.organisationId),
            eq(jobCard.status, 'paused'),
          ),
        );
    }
    await setContextQuery(
      { organisationId: by.organisationId, source: 'user', setBy: by.userId, keepSame: true },
      changes,
      tx,
    );
    await setContextQuery(
      { organisationId: by.organisationId, source: 'device', setBy: null, keepSame: true },
      fromDevice,
      tx,
    );
  });
}

type StoredCard = { id: string; device_id: string; started_at: Date; ended_at: Date | null };

/** Removes the empty values written when the card ended. */
async function deleteClearedQuery(card: StoredCard, executor: Executor) {
  if (!card.ended_at) {
    return;
  }
  await executor
    .delete(deviceContext)
    .where(
      and(
        eq(deviceContext.deviceId, card.device_id),
        eq(deviceContext.at, card.ended_at),
        isNull(deviceContext.valueText),
        isNull(deviceContext.valueNumber),
      ),
    );
}

/**
 * A job's values sit at its start, and their clearing at its end, so both move with the time.
 * What the move passes over is dropped; moving a start later keeps the latest value.
 */
async function moveStartQuery(deviceId: string, from: Date, to: Date, executor: Executor) {
  const at = (time: Date) => sql`${time.toISOString()}::timestamptz`;

  if (to > from) {
    await executor.execute(sql`
      delete from device_context c where c.device_id = ${deviceId} and c.at >= ${at(from)} and c.at < ${at(to)}
        and exists (select 1 from device_context n where n.device_id = c.device_id
          and n.parameter_id = c.parameter_id and n.at > c.at and n.at <= ${at(to)})`);
    await executor.execute(sql`
      update device_context set at = ${at(to)}
      where device_id = ${deviceId} and at >= ${at(from)} and at < ${at(to)}`);
    await clearAfterEndQuery(deviceId, from, executor);
  } else {
    await executor.execute(sql`
      delete from device_context where device_id = ${deviceId} and at >= ${at(to)} and at < ${at(from)}
        and parameter_id in (select parameter_id from device_context
          where device_id = ${deviceId} and at = ${at(from)})`);
    await executor.execute(sql`
      update device_context set at = ${at(to)} where device_id = ${deviceId} and at = ${at(from)}`);
  }
}

/**
 * Empties a device's details where a job ended. The next job may have started at that very moment and
 * overwritten the emptying, so once it moves or goes, the ended job's values would come back.
 * Keys that outlast a job stay, as when it ends.
 */
async function clearAfterEndQuery(deviceId: string, at: Date, executor: Executor) {
  const time = sql`${at.toISOString()}::timestamptz`;

  await executor.execute(sql`
    insert into device_context (id, organization_id, device_id, parameter_id, at, source)
    select gen_random_uuid()::text, held.organization_id, ${deviceId}, held.parameter_id, ${time}, 'user'
    from (select distinct on (parameter_id) * from device_context
      where device_id = ${deviceId} and at < ${time} order by parameter_id, at desc) held
    join parameters p on p.id = held.parameter_id
    where (held.value_text is not null or held.value_number is not null)
      and not p.outlasts_job
      and exists (select 1 from job_cards where device_id = ${deviceId} and ended_at = ${time})
    on conflict do nothing`);
}

async function moveEndQuery(deviceId: string, from: Date, to: Date, executor: Executor) {
  const at = (time: Date) => sql`${time.toISOString()}::timestamptz`;

  const [low, high] = from < to ? [from, to] : [to, from];

  await executor.execute(sql`
    delete from device_context where device_id = ${deviceId} and at > ${at(low)} and at < ${at(high)}`);
  // Values at the new end, or where the next job starts, belong to that job, so they stay.
  await executor.execute(sql`
    update device_context c set at = ${at(to)} where c.device_id = ${deviceId} and c.at = ${at(from)}
      and not exists (select 1 from device_context n
        where n.device_id = c.device_id and n.parameter_id = c.parameter_id and n.at = ${at(to)})
      and not exists (select 1 from job_cards where device_id = ${deviceId} and started_at = ${at(from)})`);
  await clearAfterEndQuery(deviceId, to, executor);
}

/** The state after an update, or undefined when it stays. A job without an end is always running. */
function statusAfter(card: StoredCard, endedAt: Date | null | undefined, paused: boolean | undefined) {
  if (!(endedAt === undefined ? card.ended_at : endedAt)) {
    return 'running';
  }
  if (paused === undefined) {
    // Correcting the end of a paused job leaves it paused.
    return card.ended_at ? undefined : 'ended';
  }

  return paused ? 'paused' : 'ended';
}

/**
 * `changes` replace a value at the same moment; `added` are new changes during the job, and
 * `cleared` empties the job's details from the end time. Neither repeats the value already there.
 */
export function updateJobCardQuery(
  card: StoredCard,
  update: {
    endedAt: Date | null | undefined;
    startedAt?: Date;
    paused?: boolean;
    remaining?: number | null;
    changes: ContextChangeValues[];
    added: ContextChangeValues[];
    cleared: ContextChangeValues[];
    /** Empty values at the end of an ended job; never replace what is already there. */
    closing: ContextChangeValues[];
  },
  by: Writer,
) {
  const target = { organisationId: by.organisationId, source: 'user' as const, setBy: by.userId };

  const { endedAt, startedAt, paused, remaining } = update;

  return db.transaction(async (tx) => {
    // The job row goes first: the database refuses an overlap or an end before the start.
    if (startedAt || endedAt !== undefined || paused !== undefined) {
      await tx
        .update(jobCard)
        .set({ startedAt, endedAt, status: statusAfter(card, endedAt, paused), remaining })
        .where(eq(jobCard.id, card.id));
    }
    if (startedAt) {
      await moveStartQuery(card.device_id, card.started_at, startedAt, tx);
    }
    if (endedAt && card.ended_at) {
      await moveEndQuery(card.device_id, card.ended_at, endedAt, tx);
    } else if (endedAt !== undefined) {
      await deleteClearedQuery(card, tx);
    }
    await setContextQuery({ ...target, keepSame: true }, update.changes, tx);
    await setContextQuery(target, [...update.added, ...update.cleared], tx);
    if (update.closing.length > 0) {
      await tx
        .insert(deviceContext)
        .values(
          update.closing.map(({ definitionId, ...row }) => ({
            ...row,
            id: crypto.randomUUID(),
            organizationId: by.organisationId,
            parameterId: definitionId,
            source: 'user' as const,
            setBy: by.userId,
          })),
        )
        .onConflictDoNothing();
    }
  });
}

/** Removes the card, the values people set during it and those it started with. */
export function deleteJobCardQuery(card: StoredCard) {
  return db.transaction(async (tx) => {
    await deleteClearedQuery(card, tx);
    await tx
      .delete(deviceContext)
      .where(
        and(
          eq(deviceContext.deviceId, card.device_id),
          gte(deviceContext.at, card.started_at),
          card.ended_at ? lt(deviceContext.at, card.ended_at) : undefined,
          or(eq(deviceContext.source, 'user'), eq(deviceContext.at, card.started_at)),
        ),
      );
    await tx.delete(jobCard).where(eq(jobCard.id, card.id));
    await clearAfterEndQuery(card.device_id, card.started_at, tx);
  });
}

/**
 * The device's jobs that overlap [from, to), with their text details, the rejected totals the
 * device sent and the entries people made.
 */
export async function listJobRejectFactsQuery(deviceId: string, from: Date, to: Date) {
  const cards = await db
    .select({ id: jobCard.id, startedAt: jobCard.startedAt, endedAt: jobCard.endedAt })
    .from(jobCard)
    .where(
      and(
        eq(jobCard.deviceId, deviceId),
        lt(jobCard.startedAt, to),
        or(isNull(jobCard.endedAt), gt(jobCard.endedAt, from)),
      ),
    );

  const ids = cards.map((card) => card.id);

  if (ids.length === 0) {
    return { cards, context: [], entries: [] };
  }

  const [context, entries] = await Promise.all([
    db
      .select({
        card_id: jobCard.id,
        key: parameter.key,
        label: parameter.label,
        position: parameter.position,
        value_text: deviceContext.valueText,
        value_number: deviceContext.valueNumber,
      })
      .from(jobCard)
      .innerJoin(deviceContext, duringCard())
      .innerJoin(parameter, eq(deviceContext.parameterId, parameter.id))
      .where(
        and(
          inArray(jobCard.id, ids),
          or(
            isNotNull(deviceContext.valueText),
            and(isNull(parameter.organizationId), eq(parameter.key, 'rejected')),
          ),
        ),
      )
      .orderBy(asc(deviceContext.at)),
    db
      .select({
        card_id: jobReject.jobCardId,
        quantity: jobReject.quantity,
        values: entryValuesColumn('reject'),
        operator: jobReject.operator,
      })
      .from(jobReject)
      .where(inArray(jobReject.jobCardId, ids)),
  ]);

  return {
    cards,
    context,
    entries: entries.map(({ values, ...entry }) => ({
      ...entry,
      reason: textOf(values, entryKeys.rejectReason),
    })),
  };
}
