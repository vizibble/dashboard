import { oeeContextKeys } from '@vizibble/shared/context';
import {
  createJobsSchema,
  createRejectSchema,
  jobListQuerySchema,
  jobScheduleQuerySchema,
  jobScheduleSchema,
  jobSchema,
  startJobSchema,
  UNDO_MINUTES,
  undoJobsSchema,
  updateJobRunSchema,
  updateJobSchema,
  type Job,
  type NewJob,
} from '@vizibble/shared/jobs';
import type { Request, Response } from 'express';

import { resolveProductionDays } from '@/lib/analytics/time-range';
import { assertRequired, enteredChanges } from '@/lib/context/set-context';
import { ApiError, body, parse, sendData, uuidParam } from '@/lib/core/http';
import { recalculateFromJob } from '@/lib/telemetry/recalculate';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { currentUserId } from '@/middleware/require-user';
import { listShiftWindowsQuery } from '@/models/activity.models';
import {
  listContextAtQuery,
  listDeviceContextKeysQuery,
  type ContextChangeValues,
} from '@/models/context.models';
import { findDeviceRowQuery } from '@/models/devices.models';
import {
  deleteJobQuery,
  deleteJobRejectQuery,
  findJobRunQuery,
  findJobsQuery,
  insertJobRejectQuery,
  insertJobsQuery,
  listJobRejectsQuery,
  listJobRunChangesQuery,
  listJobRunsQuery,
  listJobsQuery,
  listPlansOnQuery,
  listUndoableQuery,
  undoJobsQuery,
  updateJobRunQuery,
  updatePlannedJobQuery,
  type JobPlan,
  type JobStart,
} from '@/models/jobs.models';
import { findCalendarQuery } from '@/models/organisation.models';

type JobRow = Awaited<ReturnType<typeof listJobsQuery>>[number];

type Keys = Awaited<ReturnType<typeof listDeviceContextKeysQuery>>;

function statusOf(closedAt: Date | null, runs: { ended_at: Date | null }[]): Job['status'] {
  if (runs.length === 0) {
    return 'planned';
  }
  if (runs.some((run) => !run.ended_at)) {
    return 'running';
  }

  return closedAt ? 'done' : 'paused';
}

/** Every key of a template with its value, by the key's id. */
const keyValues = (keys: Keys, values: Map<string, string | number | null>) =>
  keys.map((key) => ({
    ...key,
    data_type: key.data_type === 'string' ? ('string' as const) : ('number' as const),
    value: values.get(key.id) ?? null,
  }));

/** Jobs with their runs, and every key of the device's template with its latest value. */
async function withRuns(rows: JobRow[]): Promise<Job[]> {
  const runs = await listJobRunsQuery(rows.map((row) => row.id));

  const runIds = runs.map((run) => run.id);

  const templateIds = [...new Set([...rows, ...runs].map((row) => row.template_id))];

  const [keyLists, changes, rejects] = await Promise.all([
    Promise.all(templateIds.map((templateId) => listDeviceContextKeysQuery(templateId))),
    listJobRunChangesQuery(runIds),
    listJobRejectsQuery(runIds),
  ]);

  const keysOf = new Map(templateIds.map((templateId, index) => [templateId, keyLists[index] ?? []]));

  const changesOf = Map.groupBy(changes, (row) => row.run_id);

  const rejectsOf = Map.groupBy(rejects, (row) => row.run_id);

  const runsOf = Map.groupBy(runs, (run) => run.job_id);

  return rows.map(({ template_id: templateId, closed_at: closedAt, planned, ...row }) => {
    const own = (runsOf.get(row.id) ?? []).map(({ template_id: runTemplate, job_id: _job, ...run }) => {
      const during = changesOf.get(run.id) ?? [];

      return {
        ...run,
        // Rows are oldest first, so the last one of each key wins.
        values: keyValues(
          keysOf.get(runTemplate) ?? [],
          new Map(during.map((change) => [change.definition_id, change.value_text ?? change.value_number])),
        ),
        rejects: (rejectsOf.get(run.id) ?? []).map(({ run_id: _run, ...reject }) => reject),
        changes: during.map((change) => ({
          key: change.key,
          label: change.label,
          value: change.value_text ?? change.value_number,
          at: change.at,
          by: change.source === 'device' ? null : (change.set_by ?? 'Someone'),
        })),
      };
    });

    const last = own.at(-1);

    return {
      ...row,
      status: statusOf(closedAt, own),
      device_id: last?.device_id ?? row.device_id,
      device_name: last?.device_name ?? row.device_name,
      values:
        last?.values ??
        keyValues(keysOf.get(templateId) ?? [], new Map(planned.map(({ id, value }) => [id, value]))),
      runs: own,
    };
  });
}

async function sendJobs(res: Response, ids: string[], organisationId: string, status: number) {
  return sendData(res, await withRuns(await findJobsQuery(ids, organisationId)), status, jobSchema.array());
}

async function sendJob(res: Response, id: string, organisationId: string, status = 200) {
  const [job] = await withRuns(await findJobsQuery([id], organisationId));

  if (!job) {
    throw new ApiError(404, 'Job not found.');
  }

  return sendData(res, job, status, jobSchema);
}

async function jobOfRequest(req: Request) {
  const [job] = await withRuns(
    await findJobsQuery([uuidParam(req.params.jobId, 'job id')], currentOrganisationId(req)),
  );

  if (!job) {
    throw new ApiError(404, 'Job not found.');
  }

  return job;
}

async function runOfRequest(req: Request) {
  const run = await findJobRunQuery(uuidParam(req.params.runId, 'job id'), currentOrganisationId(req));

  if (!run) {
    throw new ApiError(404, 'Job not found.');
  }

  return run;
}

async function deviceOf(id: string, organisationId: string) {
  const device = await findDeviceRowQuery(id, organisationId);

  if (!device) {
    throw new ApiError(404, 'Device not found.');
  }

  return device;
}

/** A minute of slack for phones whose clock runs ahead. */
const isFuture = (at: Date) => at.getTime() > Date.now() + 60_000;

function assertNotFuture(at: Date) {
  if (isFuture(at)) {
    throw new ApiError(400, 'The time cannot be in the future.');
  }
}

export async function listJobsController(req: Request, res: Response) {
  const { device_id: deviceId, from, to } = parse(jobListQuerySchema, req.query);

  const rows = await listJobsQuery(currentOrganisationId(req), {
    deviceId,
    range: from && to ? { from: new Date(from), to: new Date(to) } : undefined,
  });

  return sendData(res, await withRuns(rows), 200, jobSchema.array());
}

export async function getJobController(req: Request, res: Response) {
  return sendData(res, await jobOfRequest(req), 200, jobSchema);
}

export async function jobScheduleController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const { date, days } = parse(jobScheduleQuerySchema, req.query);

  const calendar = await findCalendarQuery(organisationId);

  const range = await resolveProductionDays(calendar, date, days);

  const [shifts, rows] = await Promise.all([
    listShiftWindowsQuery(organisationId, calendar.timezone, range.from, range.to),
    listJobsQuery(organisationId, { range }),
  ]);

  return sendData(
    res,
    {
      ...range,
      timezone: calendar.timezone,
      shifts: (shifts ?? [])
        // A shift belongs to the day it starts in.
        .filter((shift) => shift.from >= range.from)
        .sort((a, b) => a.from.getTime() - b.from.getTime()),
      jobs: await withRuns(rows),
    },
    200,
    jobScheduleSchema,
  );
}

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

/** Checks one job to start, down to what goes in the database. */
async function prepareStart(
  organisationId: string,
  input: Pick<NewJob, 'device_id' | 'values' | 'ends_at'> & { at: Date; jobId?: string },
) {
  const device = await deviceOf(input.device_id, organisationId);

  const keys = await listDeviceContextKeysQuery(device.templateId);

  // A job carried on may have names that have left their list since.
  const entered = await enteredChanges(
    organisationId,
    device.id,
    keys,
    input.values.map((value) => ({ ...value, at: input.at })),
    !input.jobId,
  );

  const { changes, fromDevice } = await withDeviceValues(device, keys, entered, input.at);

  // Another device may not have asked for the same details.
  if (!input.jobId) {
    assertRequired(keys, [...changes, ...fromDevice]);
  }

  const start: JobStart = {
    jobId: input.jobId ?? crypto.randomUUID(),
    isNew: !input.jobId,
    deviceId: device.id,
    startedAt: input.at,
    endedAt: input.ends_at ? new Date(input.ends_at) : null,
    changes,
    fromDevice,
  };

  return { device, start };
}

async function preparePlan(organisationId: string, input: NewJob, at: Date) {
  const device = await deviceOf(input.device_id, organisationId);

  const keys = await listDeviceContextKeysQuery(device.templateId);

  const changes = await enteredChanges(
    organisationId,
    device.id,
    keys,
    input.values.map((value) => ({ ...value, at })),
  );

  const plan: JobPlan = {
    jobId: crypto.randomUUID(),
    deviceId: device.id,
    plannedStart: at,
    plannedEnd: input.ends_at ? new Date(input.ends_at) : null,
    changes,
  };

  return { device, plan };
}

/** Plans on one device must not overlap. One without an end only takes its start. */
async function assertPlansFit(
  plans: (Pick<JobPlan, 'deviceId' | 'plannedStart' | 'plannedEnd' | 'jobId'> & { name: string })[],
) {
  if (plans.length === 0) {
    return;
  }
  const stored = await listPlansOnQuery(
    plans.map((plan) => plan.deviceId),
    new Date(Math.min(...plans.map((plan) => plan.plannedStart.getTime()))),
  );

  const moving = new Set(plans.map((plan) => plan.jobId));

  const taken = stored.flatMap(({ id, deviceId, from, to }) =>
    from && !moving.has(id) ? [{ deviceId, from: from.getTime(), to: (to ?? from).getTime() }] : [],
  );

  for (const { deviceId, plannedStart, plannedEnd, name } of plans) {
    const from = plannedStart.getTime();

    const to = (plannedEnd ?? plannedStart).getTime();

    if (
      taken.some(
        (other) =>
          other.deviceId === deviceId && (from === other.from || (from < other.to && other.from < to)),
      )
    ) {
      throw new ApiError(409, `${name} already has a job planned then.`);
    }
    taken.push({ deviceId, from, to });
  }
}

export async function createJobsController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const { jobs } = parse(createJobsSchema, body(req));

  const now = new Date();

  const inputs = jobs.map((input) => ({ input, at: input.starts_at ? new Date(input.starts_at) : now }));

  const starting = inputs.filter(({ at }) => !isFuture(at));

  for (const { input, at } of starting) {
    if (input.ends_at) {
      assertNotFuture(new Date(input.ends_at));
      if (new Date(input.ends_at) <= at) {
        throw new ApiError(400, 'A job must end after it starts.');
      }
    }
  }
  // Oldest first, so several jobs on one device follow each other.
  starting.sort((a, b) => a.at.getTime() - b.at.getTime());
  const [starts, plans] = await Promise.all([
    Promise.all(starting.map(({ input, at }) => prepareStart(organisationId, { ...input, at }))),
    Promise.all(
      inputs.filter(({ at }) => isFuture(at)).map(({ input, at }) => preparePlan(organisationId, input, at)),
    ),
  ]);

  await assertPlansFit(plans.map(({ plan, device }) => ({ ...plan, name: device.name })));
  await insertJobsQuery(
    starts.map(({ start }) => start),
    plans.map(({ plan }) => plan),
    { organisationId, userId: currentUserId(req) },
  );
  for (const { device, start } of starts) {
    await recalculateFromJob(device, [start.startedAt]);
  }

  return sendJobs(
    res,
    [...starts.map(({ start }) => start.jobId), ...plans.map(({ plan }) => plan.jobId)],
    organisationId,
    201,
  );
}

/** Starts a planned job, or the next run of a paused one. */
export async function startJobController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const input = parse(startJobSchema, body(req));

  const job = await jobOfRequest(req);

  const deviceId = input.device_id ?? job.device_id;

  const last = job.runs.at(-1);

  // A running job can only move: it ends on its device as it starts on the other.
  if (job.status === 'running' && deviceId === job.device_id) {
    throw new ApiError(409, 'This job is already running.');
  }
  const at = input.at ? new Date(input.at) : new Date();

  assertNotFuture(at);
  if (last && at < (last.ended_at ?? last.started_at)) {
    throw new ApiError(400, 'The job was still running then. Pick a later time.');
  }
  const { device, start } = await prepareStart(organisationId, {
    jobId: job.id,
    device_id: deviceId,
    at,
    values: await carriedValues(job, deviceId, organisationId),
  });

  const from = last && !last.ended_at ? await findJobRunQuery(last.id, organisationId) : undefined;

  await insertJobsQuery([start], [], { organisationId, userId: currentUserId(req) }, from);
  await recalculateFromJob(device, [at]);
  if (from) {
    await recalculateFromJob({ id: from.device_id, templateId: from.template_id }, [at]);
  }

  return sendJob(res, job.id, organisationId);
}

/** The job's details that the device asks for. Filled ones are set again there, and rejects stay behind. */
async function carriedValues(job: Job, deviceId: string, organisationId: string) {
  const { templateId } = await deviceOf(deviceId, organisationId);

  const asked = await listDeviceContextKeysQuery(templateId);

  return job.values
    .filter(
      (value) =>
        value.value !== null &&
        value.key !== oeeContextKeys.rejected &&
        asked.some((key) => key.id === value.id) &&
        !asked.some((key) => key.id === value.filled_by),
    )
    .map(({ key, value }) => ({ key, value }));
}

export async function updateJobController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const values = parse(updateJobSchema, body(req));

  const job = await jobOfRequest(req);

  if (job.status !== 'planned' || !job.planned_start) {
    throw new ApiError(409, 'This job has already started.');
  }
  const plannedStart = values.planned_start ? new Date(values.planned_start) : job.planned_start;

  let plannedEnd = job.planned_end;

  if (values.planned_end !== undefined) {
    plannedEnd = values.planned_end ? new Date(values.planned_end) : null;
  }
  if (values.planned_start && !isFuture(plannedStart)) {
    throw new ApiError(400, 'The time must be in the future.');
  }
  if (plannedEnd && plannedEnd <= plannedStart) {
    throw new ApiError(400, 'A job must end after it starts.');
  }
  const device = await deviceOf(values.device_id ?? job.device_id, organisationId);

  const keys = await listDeviceContextKeysQuery(device.templateId);

  const changes = await enteredChanges(
    organisationId,
    device.id,
    keys,
    (values.values ?? []).map((value) => ({ ...value, at: plannedStart })),
  );

  await assertPlansFit([{ jobId: job.id, deviceId: device.id, plannedStart, plannedEnd, name: device.name }]);
  await updatePlannedJobQuery(job.id, { deviceId: device.id, plannedStart, plannedEnd }, changes);

  return sendJob(res, job.id, organisationId);
}

export async function updateJobRunController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const values = parse(updateJobRunSchema, body(req));

  const run = await runOfRequest(req);

  const endedAt = typeof values.ended_at === 'string' ? new Date(values.ended_at) : values.ended_at;

  const startedAt = values.started_at ? new Date(values.started_at) : undefined;

  for (const time of [startedAt, endedAt]) {
    if (time) {
      assertNotFuture(time);
    }
  }
  const at = values.at ? new Date(values.at) : undefined;

  if (at && (at < run.started_at || at.getTime() > Date.now() || (run.ended_at && at >= run.ended_at))) {
    throw new ApiError(400, 'The time must be during the job.');
  }
  const keys = await listDeviceContextKeysQuery(run.template_id);

  const changes = await enteredChanges(
    organisationId,
    run.device_id,
    keys,
    (values.values ?? []).map((value) => ({ ...value, at: at ?? startedAt ?? run.started_at })),
  );

  // Only what is being changed: a detail made required later must not block an older job.
  assertRequired(
    keys.filter((key) => changes.some((change) => change.definitionId === key.id)),
    changes,
  );

  await updateJobRunQuery(
    run,
    {
      endedAt,
      startedAt,
      paused: values.paused ?? false,
      changes,
      corrects: !at,
    },
    { organisationId, userId: currentUserId(req) },
  );
  await recalculateFromJob({ id: run.device_id, templateId: run.template_id }, [
    ...changes.map((change) => change.at),
    startedAt,
    startedAt && run.started_at,
    endedAt,
    endedAt !== undefined && run.ended_at,
  ]);

  return sendJob(res, run.job_id, organisationId);
}

export async function undoJobsController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const { job_ids: jobIds, reopen_run_ids: reopenIds } = parse(undoJobsSchema, body(req));

  const since = new Date(Date.now() - UNDO_MINUTES * 60_000);

  const known = await findJobsQuery(jobIds, organisationId);

  const undoable = await listUndoableQuery(
    known.map((job) => job.id),
    currentUserId(req),
    since,
  );

  if (
    undoable.length !== new Set(jobIds).size ||
    undoable.some(({ runId, runs, freshJob }) => !runId && !(runs === 0 && freshJob))
  ) {
    throw new ApiError(409, 'This can no longer be undone.');
  }
  const find = async (id: string) => {
    const run = await findJobRunQuery(id, organisationId);

    if (!run) {
      throw new ApiError(409, 'This can no longer be undone.');
    }

    return run;
  };

  const runs = await Promise.all(undoable.flatMap(({ runId }) => (runId ? [find(runId)] : [])));

  const reopen = await Promise.all(reopenIds.map(find));

  // Only what starting these jobs had ended.
  if (
    reopen.some(
      (run) =>
        !runs.some(
          (started) =>
            started.device_id === run.device_id && started.started_at.getTime() === run.ended_at?.getTime(),
        ),
    )
  ) {
    throw new ApiError(409, 'This can no longer be undone.');
  }
  await undoJobsQuery({
    runs,
    reopen,
    // A job that was planned before, or had runs before, goes back to that.
    jobIds: undoable.filter((job) => job.runs === 0 || (job.runs === 1 && !job.planned)).map((job) => job.id),
  });
  for (const run of runs) {
    await recalculateFromJob({ id: run.device_id, templateId: run.template_id }, [run.started_at]);
  }
  res.status(204).end();
}

export async function deleteJobController(req: Request, res: Response) {
  const job = await jobOfRequest(req);

  await deleteJobQuery(job.id);
  for (const run of job.runs) {
    const device = await findDeviceRowQuery(run.device_id, currentOrganisationId(req));

    if (device) {
      await recalculateFromJob(device, [run.started_at]);
    }
  }
  res.status(204).end();
}

export async function createRejectController(req: Request, res: Response) {
  const values = parse(createRejectSchema, body(req));

  const run = await runOfRequest(req);

  const at = values.at ? new Date(values.at) : new Date();

  if (at < run.started_at || at.getTime() > Date.now()) {
    throw new ApiError(400, 'The time must be after the job started and not in the future.');
  }
  const names = new Set(
    (await listJobRunChangesQuery([run.id])).flatMap((row) =>
      row.key === 'operator' && row.value_text !== null ? [row.value_text] : [],
    ),
  );

  if (values.operator && !names.has(values.operator)) {
    throw new ApiError(400, 'Choose an operator who worked on this job.');
  }
  const keys = await listDeviceContextKeysQuery(run.template_id, 'reject');

  const changes = await enteredChanges(
    currentOrganisationId(req),
    run.device_id,
    keys,
    values.values.map((value) => ({ ...value, at })),
  );

  assertRequired(keys, changes);
  await insertJobRejectQuery(
    {
      id: crypto.randomUUID(),
      jobRunId: run.id,
      at,
      quantity: values.quantity,
      // With one operator the job already says who.
      operator: names.size > 1 ? (values.operator ?? null) : null,
      createdBy: currentUserId(req),
    },
    changes,
  );

  return sendJob(res, run.job_id, currentOrganisationId(req), 201);
}

export async function deleteRejectController(req: Request, res: Response) {
  const run = await runOfRequest(req);

  if (!(await deleteJobRejectQuery(uuidParam(req.params.rejectId, 'entry id'), run.id))) {
    throw new ApiError(404, 'Entry not found.');
  }

  return sendJob(res, run.job_id, currentOrganisationId(req));
}
