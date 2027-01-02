import { entryKeys } from '@vizibble/shared/context';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  notExists,
  or,
  sql,
} from 'drizzle-orm';

import { db } from '@/db/client';
import { device, deviceContext, job, jobReject, jobRun, parameter, user } from '@/db/schema';
import { setContextQuery, type ContextChangeValues, type Executor } from '@/models/context.models';
import { entryValuesColumn, setEntryValuesQuery, textOf } from '@/models/entries.models';

const jobColumns = {
  id: job.id,
  device_id: job.deviceId,
  device_name: device.name,
  template_id: device.templateId,
  planned_start: job.plannedStart,
  planned_end: job.plannedEnd,
  closed_at: job.closedAt,
  created_by: user.name,
  planned: entryValuesColumn('job'),
};

function selectJobs() {
  return db
    .select(jobColumns)
    .from(job)
    .innerJoin(device, eq(job.deviceId, device.id))
    .leftJoin(user, eq(job.createdBy, user.id));
}

type JobFilter = { deviceId?: string; range?: { from: Date; to: Date } };

/** The jobs that were or are planned to be made in the range; without one, every open job and each device's last. */
export function listJobsQuery(organisationId: string, { deviceId, range }: JobFilter) {
  const runs = (where: ReturnType<typeof and>) =>
    db
      .select({ id: jobRun.jobId })
      .from(jobRun)
      .where(
        and(
          eq(jobRun.organizationId, organisationId),
          deviceId ? eq(jobRun.deviceId, deviceId) : undefined,
          where,
        ),
      );

  const onDevice = deviceId ? eq(job.deviceId, deviceId) : undefined;

  const shown = range
    ? or(
        inArray(
          job.id,
          runs(
            and(lt(jobRun.startedAt, range.to), or(isNull(jobRun.endedAt), gt(jobRun.endedAt, range.from))),
          ),
        ),
        and(
          onDevice,
          lt(job.plannedStart, range.to),
          sql`coalesce(${job.plannedEnd}, ${job.plannedStart} + interval '1 second') > ${range.from.toISOString()}::timestamptz`,
          notExists(db.select().from(jobRun).where(eq(jobRun.jobId, job.id))),
        ),
      )
    : or(
        and(isNull(job.closedAt), deviceId ? or(onDevice, inArray(job.id, runs(undefined))) : undefined),
        inArray(
          job.id,
          sql`(select distinct on (r.device_id) r.job_id from job_runs r
            where r.organization_id = ${organisationId} ${deviceId ? sql`and r.device_id = ${deviceId}` : sql``}
            order by r.device_id, r.started_at desc)`,
        ),
      );

  return selectJobs()
    .where(and(eq(job.organizationId, organisationId), shown))
    .orderBy(desc(sql`coalesce(${job.plannedStart}, ${job.createdAt})`));
}

export function findJobsQuery(ids: string[], organisationId: string) {
  return ids.length === 0
    ? Promise.resolve([])
    : selectJobs().where(and(inArray(job.id, ids), eq(job.organizationId, organisationId)));
}

const runColumns = {
  id: jobRun.id,
  job_id: jobRun.jobId,
  device_id: jobRun.deviceId,
  device_name: device.name,
  template_id: device.templateId,
  started_at: jobRun.startedAt,
  ended_at: jobRun.endedAt,
};

function selectRuns(executor: Executor = db) {
  return executor.select(runColumns).from(jobRun).innerJoin(device, eq(jobRun.deviceId, device.id));
}

/** Oldest first. */
export function listJobRunsQuery(jobIds: string[], executor: Executor = db) {
  return jobIds.length === 0
    ? Promise.resolve([])
    : selectRuns(executor).where(inArray(jobRun.jobId, jobIds)).orderBy(asc(jobRun.startedAt));
}

export async function findJobRunQuery(id: string, organisationId: string) {
  const [row] = await selectRuns().where(and(eq(jobRun.id, id), eq(jobRun.organizationId, organisationId)));

  return row;
}

/** Context rows of the run's device from its start to its end. */
const duringRun = () =>
  and(
    eq(deviceContext.deviceId, jobRun.deviceId),
    gte(deviceContext.at, jobRun.startedAt),
    or(isNull(jobRun.endedAt), lt(deviceContext.at, jobRun.endedAt)),
  );

/** What was set during each run, oldest first. */
export function listJobRunChangesQuery(runIds: string[]) {
  if (runIds.length === 0) {
    return Promise.resolve([]);
  }

  return db
    .select({
      run_id: jobRun.id,
      definition_id: deviceContext.parameterId,
      key: parameter.key,
      label: parameter.label,
      at: deviceContext.at,
      value_text: deviceContext.valueText,
      value_number: deviceContext.valueNumber,
      source: deviceContext.source,
      set_by: user.name,
    })
    .from(jobRun)
    .innerJoin(deviceContext, duringRun())
    .innerJoin(parameter, eq(deviceContext.parameterId, parameter.id))
    .leftJoin(user, eq(deviceContext.setBy, user.id))
    .where(inArray(jobRun.id, runIds))
    .orderBy(asc(deviceContext.at));
}

export function listJobRejectsQuery(runIds: string[]) {
  if (runIds.length === 0) {
    return Promise.resolve([]);
  }

  return db
    .select({
      run_id: jobReject.jobRunId,
      id: jobReject.id,
      at: jobReject.at,
      quantity: jobReject.quantity,
      values: entryValuesColumn('reject'),
      operator: jobReject.operator,
      by: user.name,
    })
    .from(jobReject)
    .leftJoin(user, eq(jobReject.createdBy, user.id))
    .where(inArray(jobReject.jobRunId, runIds))
    .orderBy(asc(jobReject.at));
}

export function insertJobRejectQuery(reject: typeof jobReject.$inferInsert, values: ContextChangeValues[]) {
  return db.transaction(async (tx) => {
    await tx.insert(jobReject).values(reject);
    await setEntryValuesQuery({ rejectId: reject.id }, values, tx);
  });
}

export async function deleteJobRejectQuery(id: string, runId: string) {
  const [row] = await db
    .delete(jobReject)
    .where(and(eq(jobReject.id, id), eq(jobReject.jobRunId, runId)))
    .returning({ id: jobReject.id });

  return row;
}

type Writer = { organisationId: string; userId: string };

type StoredRun = { id: string; job_id: string; device_id: string; started_at: Date; ended_at: Date | null };

/** Everything needed to put one job on a device. */
export type JobStart = {
  jobId: string;
  /** Left out when the job already exists. */
  isNew: boolean;
  deviceId: string;
  startedAt: Date;
  endedAt: Date | null;
  /** What was entered, and what the device sent itself before it started. */
  changes: ContextChangeValues[];
  fromDevice: ContextChangeValues[];
};

export type JobPlan = {
  jobId: string;
  deviceId: string;
  plannedStart: Date;
  plannedEnd: Date | null;
  changes: ContextChangeValues[];
};

/** Ends a run, and its job unless that is only paused. What people set after that moment goes with it. */
async function endRunQuery(run: StoredRun, at: Date, paused: boolean, tx: Executor) {
  // The run goes first: the database refuses an end before the start.
  await tx.update(jobRun).set({ endedAt: at }).where(eq(jobRun.id, run.id));
  await tx
    .delete(deviceContext)
    .where(
      and(
        eq(deviceContext.deviceId, run.device_id),
        eq(deviceContext.source, 'user'),
        gt(deviceContext.at, at),
        lte(deviceContext.at, new Date()),
      ),
    );
  await clearAfterEndQuery(run.device_id, at, tx);
  await tx
    .update(job)
    .set({ closedAt: paused ? null : at })
    .where(eq(job.id, run.job_id));
}

async function startRunQuery(start: JobStart, by: Writer, tx: Executor) {
  const { jobId, deviceId, startedAt, endedAt } = start;

  // A device makes one thing at a time, so starting a job ends the one before it at that moment.
  if (!endedAt) {
    const [running] = await selectRuns(tx)
      .where(and(eq(jobRun.deviceId, deviceId), isNull(jobRun.endedAt), lt(jobRun.startedAt, startedAt)))
      .for('update', { of: jobRun });

    if (running) {
      await endRunQuery(running, startedAt, false, tx);
    }
  }
  if (start.isNew) {
    await tx.insert(job).values({
      id: jobId,
      organizationId: by.organisationId,
      deviceId,
      closedAt: endedAt,
      createdBy: by.userId,
    });
  } else {
    await tx.update(job).set({ closedAt: endedAt }).where(eq(job.id, jobId));
  }
  await tx.insert(jobRun).values({
    id: crypto.randomUUID(),
    organizationId: by.organisationId,
    jobId,
    deviceId,
    startedAt,
    endedAt,
    createdBy: by.userId,
  });
  await setContextQuery(
    { organisationId: by.organisationId, source: 'user', setBy: by.userId, keepSame: true },
    start.changes,
    tx,
  );
  await setContextQuery(
    { organisationId: by.organisationId, source: 'device', setBy: null, keepSame: true },
    start.fromDevice,
    tx,
  );
  if (endedAt) {
    await clearAfterEndQuery(deviceId, endedAt, tx);
  }
}

/**
 * Starts and plans jobs together: all of them, or none when one is refused. `movedFrom` is the run a job
 * leaves on another device as it starts here.
 */
export function insertJobsQuery(starts: JobStart[], plans: JobPlan[], by: Writer, movedFrom?: StoredRun) {
  return db.transaction(async (tx) => {
    if (movedFrom && starts[0]) {
      await endRunQuery(movedFrom, starts[0].startedAt, true, tx);
    }
    for (const start of starts) {
      await startRunQuery(start, by, tx);
    }
    for (const plan of plans) {
      await tx.insert(job).values({
        id: plan.jobId,
        organizationId: by.organisationId,
        deviceId: plan.deviceId,
        plannedStart: plan.plannedStart,
        plannedEnd: plan.plannedEnd,
        createdBy: by.userId,
      });
      await setEntryValuesQuery({ jobId: plan.jobId }, plan.changes, tx);
    }
  });
}

export function updatePlannedJobQuery(
  id: string,
  values: Partial<Pick<JobPlan, 'deviceId' | 'plannedStart' | 'plannedEnd'>>,
  changes: ContextChangeValues[],
) {
  return db.transaction(async (tx) => {
    if (Object.values(values).some((value) => value !== undefined)) {
      await tx.update(job).set(values).where(eq(job.id, id));
    }
    await setEntryValuesQuery({ jobId: id }, changes, tx);
  });
}

/** Planned jobs on these devices that have not started, to check a plan against. */
export function listPlansOnQuery(deviceIds: string[], after: Date) {
  return db
    .select({ id: job.id, deviceId: job.deviceId, from: job.plannedStart, to: job.plannedEnd })
    .from(job)
    .where(
      and(
        inArray(job.deviceId, deviceIds),
        sql`coalesce(${job.plannedEnd}, ${job.plannedStart}) >= ${after.toISOString()}::timestamptz`,
        notExists(db.select().from(jobRun).where(eq(jobRun.jobId, job.id))),
      ),
    );
}

/** Removes the empty values written when the run ended. */
async function deleteClearedQuery(run: StoredRun, executor: Executor) {
  if (!run.ended_at) {
    return;
  }
  await executor
    .delete(deviceContext)
    .where(
      and(
        eq(deviceContext.deviceId, run.device_id),
        eq(deviceContext.at, run.ended_at),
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
      and exists (select 1 from job_runs where device_id = ${deviceId} and ended_at = ${time})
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
      and not exists (select 1 from job_runs where device_id = ${deviceId} and started_at = ${at(from)})`);
  await clearAfterEndQuery(deviceId, to, executor);
}

export function updateJobRunQuery(
  run: StoredRun,
  update: {
    endedAt: Date | null | undefined;
    startedAt?: Date;
    paused: boolean;
    changes: ContextChangeValues[];
    /** The changes hold for the whole run, in place of what people entered for those keys during it. */
    corrects: boolean;
  },
  by: Writer,
) {
  const { endedAt, startedAt, paused } = update;

  return db.transaction(async (tx) => {
    if (startedAt) {
      // Both times at once: the database refuses an overlap or an end before the start.
      await tx
        .update(jobRun)
        .set({ startedAt, ...(endedAt && run.ended_at ? { endedAt } : {}) })
        .where(eq(jobRun.id, run.id));
      await moveStartQuery(run.device_id, run.started_at, startedAt, tx);
    }
    if (endedAt && run.ended_at) {
      await tx.update(jobRun).set({ endedAt }).where(eq(jobRun.id, run.id));
      await moveEndQuery(run.device_id, run.ended_at, endedAt, tx);
      await tx
        .update(job)
        .set({ closedAt: endedAt })
        .where(and(eq(job.id, run.job_id), eq(job.closedAt, run.ended_at)));
    } else if (endedAt) {
      await endRunQuery(run, endedAt, paused, tx);
    } else if (endedAt === null) {
      await reopenRunQuery(run, tx);
    }
    if (update.changes.length === 0) {
      return;
    }
    const from = startedAt ?? run.started_at;

    const to = endedAt === undefined ? run.ended_at : endedAt;

    if (update.corrects) {
      await tx.delete(deviceContext).where(
        and(
          eq(deviceContext.deviceId, run.device_id),
          eq(deviceContext.source, 'user'),
          inArray(
            deviceContext.parameterId,
            update.changes.map((change) => change.definitionId),
          ),
          gt(deviceContext.at, from),
          to ? lt(deviceContext.at, to) : undefined,
        ),
      );
    }
    await setContextQuery(
      {
        organisationId: by.organisationId,
        source: 'user',
        setBy: by.userId,
        // A job keeps all its details at its start, also one that was the same before.
        keepSame: update.corrects,
      },
      update.changes,
      tx,
    );
    // A detail filled in after the job ended must not stay on the device afterwards.
    if (to) {
      await clearAfterEndQuery(run.device_id, to, tx);
    }
  });
}

async function reopenRunQuery(run: StoredRun, tx: Executor) {
  await tx.update(jobRun).set({ endedAt: null }).where(eq(jobRun.id, run.id));
  await deleteClearedQuery(run, tx);
  await tx.update(job).set({ closedAt: null }).where(eq(job.id, run.job_id));
}

/** Removes a run, the values people set during it and those it started with. */
async function deleteRunQuery(run: StoredRun, tx: Executor) {
  await deleteClearedQuery(run, tx);
  await tx
    .delete(deviceContext)
    .where(
      and(
        eq(deviceContext.deviceId, run.device_id),
        gte(deviceContext.at, run.started_at),
        run.ended_at ? lt(deviceContext.at, run.ended_at) : undefined,
        or(eq(deviceContext.source, 'user'), eq(deviceContext.at, run.started_at)),
      ),
    );
  await tx.delete(jobRun).where(eq(jobRun.id, run.id));
  await clearAfterEndQuery(run.device_id, run.started_at, tx);
}

export function deleteJobQuery(id: string) {
  return db.transaction(async (tx) => {
    for (const run of await listJobRunsQuery([id], tx)) {
      await deleteRunQuery(run, tx);
    }
    await tx.delete(job).where(eq(job.id, id));
  });
}

/** What each of these jobs last did, and who did it when: only a fresh slip can be taken back. */
export function listUndoableQuery(jobIds: string[], userId: string, since: Date) {
  return db
    .select({
      id: job.id,
      planned: sql<boolean>`${job.plannedStart} is not null`,
      freshJob: sql<boolean>`${job.createdBy} = ${userId} and ${job.createdAt} >= ${since.toISOString()}::timestamptz`,
      runId: sql<string | null>`(select r.id from job_runs r where r.job_id = jobs.id
        and r.created_by = ${userId} and r.created_at >= ${since.toISOString()}::timestamptz
        order by r.started_at desc limit 1)`,
      runs: sql<number>`(select count(*)::int from job_runs r where r.job_id = jobs.id)`,
    })
    .from(job)
    .where(inArray(job.id, jobIds));
}

/** Takes the runs back, reopens what their start ended, and removes the jobs that were only just made. */
export function undoJobsQuery(undo: { runs: StoredRun[]; reopen: StoredRun[]; jobIds: string[] }) {
  return db.transaction(async (tx) => {
    for (const run of undo.runs) {
      await deleteRunQuery(run, tx);
      await tx.update(job).set({ closedAt: null }).where(eq(job.id, run.job_id));
    }
    for (const run of undo.reopen) {
      await reopenRunQuery(run, tx);
    }
    if (undo.jobIds.length > 0) {
      await tx.delete(job).where(inArray(job.id, undo.jobIds));
    }
  });
}

/**
 * The device's runs that overlap [from, to), with their text details, the rejected totals the
 * device sent and the entries people made.
 */
export async function listJobRejectFactsQuery(deviceId: string, from: Date, to: Date) {
  const runs = await db
    .select({ id: jobRun.id, startedAt: jobRun.startedAt, endedAt: jobRun.endedAt })
    .from(jobRun)
    .where(
      and(
        eq(jobRun.deviceId, deviceId),
        lt(jobRun.startedAt, to),
        or(isNull(jobRun.endedAt), gt(jobRun.endedAt, from)),
      ),
    );

  const ids = runs.map((run) => run.id);

  if (ids.length === 0) {
    return { runs, context: [], entries: [] };
  }

  const [context, entries] = await Promise.all([
    db
      .select({
        run_id: jobRun.id,
        key: parameter.key,
        label: parameter.label,
        position: parameter.position,
        value_text: deviceContext.valueText,
        value_number: deviceContext.valueNumber,
      })
      .from(jobRun)
      .innerJoin(deviceContext, duringRun())
      .innerJoin(parameter, eq(deviceContext.parameterId, parameter.id))
      .where(
        and(
          inArray(jobRun.id, ids),
          or(
            isNotNull(deviceContext.valueText),
            and(isNull(parameter.organizationId), eq(parameter.key, 'rejected')),
          ),
        ),
      )
      .orderBy(asc(deviceContext.at)),
    db
      .select({
        run_id: jobReject.jobRunId,
        quantity: jobReject.quantity,
        values: entryValuesColumn('reject'),
        operator: jobReject.operator,
      })
      .from(jobReject)
      .where(inArray(jobReject.jobRunId, ids)),
  ]);

  return {
    runs,
    context,
    entries: entries.map(({ values, ...entry }) => ({
      ...entry,
      reason: textOf(values, entryKeys.rejectReason),
    })),
  };
}
