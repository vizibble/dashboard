import type { Job, JobSchedule, NewJob } from '@vizibble/shared/jobs';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { sql } from 'drizzle-orm';
import type { Request, Response } from 'express';

import {
  createJobsController,
  deleteJobController,
  jobScheduleController,
  listJobsController,
  startJobController,
  undoJobsController,
  updateJobController,
  updateJobRunController,
} from '@/controllers/jobs.controllers';
import { createOptionController } from '@/controllers/lists.controllers';
import { createTemplateController } from '@/controllers/templates.controllers';
import { db } from '@/db/client';
import { hashKey } from '@/lib/core/keys';
import { listContextAtQuery } from '@/models/context.models';

/** On a real database, so only where it is a throwaway: see units.test.ts. */
const enabled = Boolean(process.env.CI ?? process.env.TEST_DATABASE);

const [org, user, colleague, place, loom, press] = Array.from({ length: 6 }, () => crypto.randomUUID()) as [
  string,
  string,
  string,
  string,
  string,
  string,
];

const MINUTE = 60_000;
const NOW = Math.floor(Date.now() / MINUTE) * MINUTE;
/** Minutes from now; negative is the past. */
const at = (minute: number) => new Date(NOW + minute * MINUTE).toISOString();

type Handler = (req: Request, res: Response) => Promise<unknown>;

async function call<T>(
  handler: Handler,
  {
    body,
    params = {},
    query = {},
    userId = user,
  }: { body?: unknown; params?: Record<string, string>; query?: Record<string, string>; userId?: string },
) {
  let data: unknown;
  const res = {
    status: () => res,
    json: (value: { data: unknown }) => void (data = value.data),
    end: () => undefined,
  };
  await handler(
    { organisationId: org, userId, params, query, body } as unknown as Request,
    res as unknown as Response,
  );

  return data as T;
}

const details = (item?: string, operator?: string) => [
  ...(item ? [{ key: 'item', value: item }] : []),
  ...(operator ? [{ key: 'operator', value: operator }] : []),
];

const create = (...jobs: NewJob[]) => call<Job[]>(createJobsController, { body: { jobs } });

const start = async (item: string, minute: number, device = loom) =>
  (await create({ device_id: device, values: details(item), starts_at: at(minute) }))[0]!;

const list = (query: Record<string, string> = {}) => call<Job[]>(listJobsController, { query });

const find = async (id: string) =>
  (await list({ from: at(-9000), to: at(9000) })).find((job) => job.id === id);

const editRun = (job: Job, body: unknown) =>
  call<Job>(updateJobRunController, { body, params: { runId: job.runs.at(-1)!.id } });

const itemAt = async (minute: number, device = loom) =>
  (await listContextAtQuery(device, new Date(NOW + minute * MINUTE + 1))).find((row) => row.key === 'item')
    ?.value_text ?? null;

const valueOf = (job: Job | undefined, key: string) => job?.values.find((value) => value.key === key)?.value;

describe.skipIf(!enabled)('jobs and their runs', () => {
  beforeAll(async () => {
    await db.execute(
      sql`insert into organization (id, name, slug, timezone, day_start) values (${org}, 'Mill', ${org}, 'Asia/Kolkata', '06:00')`,
    );
    for (const id of [user, colleague]) {
      await db.execute(
        sql`insert into "user" (id, name, email, email_verified) values (${id}, 'Asha', ${`${id}@example.com`}, true)`,
      );
    }
    await db.execute(
      sql`insert into locations (id, organization_id, name) values (${place}, ${org}, 'Hall')`,
    );
    for (const [name, from, to] of [
      ['Day', '06:00', '18:00'],
      ['Night', '18:00', '06:00'],
    ]) {
      await db.execute(
        sql`insert into organisation_shifts (id, organization_id, name, start_time, end_time) values (${crypto.randomUUID()}, ${org}, ${name}, ${from}, ${to})`,
      );
    }
    for (const [key, names] of Object.entries({ item: ['A', 'B', 'C'], operator: ['Ravi', 'Meena'] })) {
      const [row] = await db.execute<{ id: string }>(
        sql`select id from parameters where key = ${key} and organization_id is null`,
      );

      for (const name of names) {
        await call(createOptionController, { body: { parameter_id: row!.id, name, values: [] } });
      }
    }
    const template = await call<{ id: string }>(createTemplateController, {
      body: {
        name: 'Loom',
        parameters: ['count', 'item', 'operator', 'target'].map((key) => ({ key })),
      },
    });

    for (const [id, name] of [
      [loom, 'Loom 1'],
      [press, 'Press 1'],
    ] as const) {
      await db.execute(sql`
        insert into devices (id, name, organization_id, location_id, template_id, device_key)
        values (${id}, ${name}, ${org}, ${place}, ${template.id}, ${hashKey(id)})`);
    }
  });

  beforeEach(async () => {
    await db.execute(sql`delete from jobs where organization_id = ${org}`);
    await db.execute(sql`delete from device_context where organization_id = ${org}`);
  });

  afterAll(async () => {
    await db.execute(sql`delete from organization where id = ${org}`);
    await db.execute(sql`delete from "user" where id in (${user}, ${colleague})`);
  });

  test('starting a job ends the one running there at the same moment', async () => {
    const first = await start('A', -60);
    const second = await start('B', -20);
    expect((await find(first.id))?.status).toBe('done');
    expect((await find(first.id))?.runs[0]?.ended_at?.toISOString?.() ?? '').toBe(at(-20));
    expect(second.status).toBe('running');
    expect([await itemAt(-30), await itemAt(-10)]).toEqual(['A', 'B']);
  });

  test('what was entered after a job was ended in the past goes with it', async () => {
    const first = await start('A', -60);
    await editRun(first, { at: at(-10), values: details(undefined, 'Meena') });
    const second = await start('B', -20);
    expect(valueOf(second, 'operator')).toBeNull();
    expect(valueOf(await find(second.id), 'operator')).toBeNull();
  });

  test('several jobs are saved together or not at all', async () => {
    await start('A', -60);
    await expect(
      create(
        { device_id: press, values: details('B'), starts_at: at(-30) },
        { device_id: loom, values: details('B'), starts_at: at(-50), ends_at: at(-40) },
      ),
    ).rejects.toThrow();
    expect(await list({ device_id: press })).toHaveLength(0);
    const both = await create(
      { device_id: press, values: details('B', 'Ravi') },
      { device_id: loom, values: details('C', 'Meena') },
    );
    expect(both.map((job) => [job.device_name, valueOf(job, 'operator')])).toEqual([
      ['Press 1', 'Ravi'],
      ['Loom 1', 'Meena'],
    ]);
  });

  test('a missed job fits before the running one and leaves it alone', async () => {
    const running = await start('B', -30);
    const [missed] = await create({
      device_id: loom,
      values: details('A'),
      starts_at: at(-90),
      ends_at: at(-30),
    });
    expect(missed?.status).toBe('done');
    expect((await find(running.id))?.status).toBe('running');
    expect([await itemAt(-60), await itemAt(-5)]).toEqual(['A', 'B']);
  });

  test('a missed job with time after it leaves nothing set there', async () => {
    await start('B', -30);
    await create({ device_id: loom, values: details('A'), starts_at: at(-90), ends_at: at(-60) });
    expect([await itemAt(-75), await itemAt(-45), await itemAt(-5)]).toEqual(['A', null, 'B']);
  });

  test('a job in the future is only planned, and starting it uses what was planned', async () => {
    const running = await start('A', -60);
    const [plan] = await create({
      device_id: loom,
      values: details('B', 'Ravi'),
      starts_at: at(60),
      ends_at: at(120),
    });
    expect([plan?.status, valueOf(plan, 'item')]).toEqual(['planned', 'B']);
    expect(await itemAt(-1)).toBe('A');
    const started = await call<Job>(startJobController, { body: {}, params: { jobId: plan!.id } });
    expect([started.status, valueOf(started, 'item'), valueOf(started, 'operator')]).toEqual([
      'running',
      'B',
      'Ravi',
    ]);
    expect((await find(running.id))?.status).toBe('done');
  });

  test('plans on one device cannot overlap, and a moved one can take its own place', async () => {
    const [plan] = await create({
      device_id: loom,
      values: details('A'),
      starts_at: at(60),
      ends_at: at(120),
    });
    const other = { values: details('B'), starts_at: at(90), ends_at: at(150) };
    await expect(create({ device_id: loom, ...other })).rejects.toThrow('already has a job planned');
    await create({ device_id: press, ...other });
    const moved = await call<Job>(updateJobController, {
      body: { planned_start: at(70), planned_end: at(130), values: details('C') },
      params: { jobId: plan!.id },
    });
    expect([valueOf(moved, 'item'), new Date(moved.planned_start!).toISOString()]).toEqual(['C', at(70)]);
    await expect(
      call(updateJobController, { body: { device_id: press }, params: { jobId: plan!.id } }),
    ).rejects.toThrow('already has a job planned');
  });

  test('a paused job resumes as the same job, also on another device', async () => {
    const job = await start('A', -60);
    const paused = await editRun(job, { ended_at: at(-40), paused: true });
    expect(paused.status).toBe('paused');
    await start('B', -35);
    const resumed = await call<Job>(startJobController, {
      body: { at: at(-10), device_id: press },
      params: { jobId: job.id },
    });
    expect([resumed.status, resumed.runs.length, resumed.device_name, valueOf(resumed, 'item')]).toEqual([
      'running',
      2,
      'Press 1',
      'A',
    ]);
    const ended = await editRun(resumed, { ended_at: at(-5) });
    expect(ended.status).toBe('done');
  });

  test('a detail counts from the job start when corrected, and from its time when changed', async () => {
    const job = await start('A', -60);
    await editRun(job, { values: details(undefined, 'Ravi') });
    const changed = await editRun(job, { at: at(-20), values: details(undefined, 'Meena') });
    expect(
      changed.runs[0]?.changes
        .filter((change) => change.key === 'operator')
        .map((change) => [change.value, new Date(change.at).toISOString()]),
    ).toEqual([
      ['Ravi', at(-60)],
      ['Meena', at(-20)],
    ]);
    const corrected = await editRun(job, { values: details('C', 'Ravi') });
    expect([corrected.runs.length, await itemAt(-50)]).toEqual([1, 'C']);
    // The whole job was Ravi's: the change half-way was part of the mistake.
    expect(corrected.runs[0]?.changes.filter((change) => change.key === 'operator')).toHaveLength(1);
  });

  test('a detail added to a finished job does not stay on the device', async () => {
    const [job] = await create({
      device_id: loom,
      values: details('A'),
      starts_at: at(-60),
      ends_at: at(-30),
    });
    await editRun(job!, { started_at: at(-70), values: details(undefined, 'Meena') });
    const inForce = async (minute: number) =>
      (await listContextAtQuery(loom, new Date(NOW + minute * MINUTE))).find((row) => row.key === 'operator')
        ?.value_text ?? null;
    expect([await inForce(-65), await inForce(-10)]).toEqual(['Meena', null]);
  });

  test('a running job moves to another device in one step', async () => {
    const job = await start('A', -60);
    const moved = await call<Job>(startJobController, {
      body: { at: at(-10), device_id: press },
      params: { jobId: job.id },
    });
    expect([moved.status, moved.device_name, moved.runs.length]).toEqual(['running', 'Press 1', 2]);
    expect([await itemAt(-20), await itemAt(-5), await itemAt(-5, press)]).toEqual(['A', null, 'A']);
    await expect(call(startJobController, { body: {}, params: { jobId: job.id } })).rejects.toThrow(
      'already',
    );
  });

  test('undo takes a start back and the job before it runs on', async () => {
    const first = await start('A', -60);
    const second = await start('B', -5);
    await call(undoJobsController, {
      body: { job_ids: [second.id], reopen_run_ids: [first.runs[0]!.id] },
    });
    expect(await find(second.id)).toBeUndefined();
    expect((await find(first.id))?.status).toBe('running');
    expect(await itemAt(-1)).toBe('A');
  });

  test('undo of a planned job that was started plans it again', async () => {
    const [plan] = await create({ device_id: loom, values: details('B'), starts_at: at(60) });
    await call(startJobController, { body: {}, params: { jobId: plan!.id } });
    await call(undoJobsController, { body: { job_ids: [plan!.id] } });
    expect([(await find(plan!.id))?.status, await itemAt(-1)]).toEqual(['planned', null]);
    await call(undoJobsController, { body: { job_ids: [plan!.id] } });
    expect(await find(plan!.id)).toBeUndefined();
  });

  test("undo is only for one's own fresh slip", async () => {
    const job = await start('A', -60);
    const body = { job_ids: [job.id] };
    await expect(call(undoJobsController, { body, userId: colleague })).rejects.toThrow('no longer');
    await db.execute(
      sql`update job_runs set created_at = now() - interval '1 hour' where job_id = ${job.id}`,
    );
    await expect(call(undoJobsController, { body })).rejects.toThrow('no longer');
    expect((await find(job.id))?.status).toBe('running');
  });

  test('deleting a job removes its details and keeps its neighbours', async () => {
    await start('A', -90);
    const middle = await start('B', -60);
    await start('C', -30);
    await call(deleteJobController, { params: { jobId: middle.id } });
    expect([await itemAt(-80), await itemAt(-45), await itemAt(-10)]).toEqual(['A', null, 'C']);
  });

  test('the list has open jobs and the last one of each device', async () => {
    await start('A', -90);
    await start('B', -60);
    const last = await start('C', -30);
    await editRun(last, { ended_at: at(-10) });
    expect((await list()).map((job) => valueOf(job, 'item'))).toEqual(['C']);
  });

  test('a schedule day runs from day start to day start, with its shifts', async () => {
    const job = await start('A', -3000);
    const day = await call<JobSchedule>(jobScheduleController, { query: {} });
    const from = new Date(day.from);
    expect(from.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' })).toBe('06:00:00');
    expect(from.getTime()).toBeLessThanOrEqual(Date.now());
    expect(new Date(day.to).getTime() - from.getTime()).toBe(24 * 60 * MINUTE);
    expect(day.shifts.map((shift) => shift.name)).toEqual(['Day', 'Night']);
    expect(new Date(day.shifts[1]!.to).getTime()).toBe(new Date(day.to).getTime());
    // Started days ago and still running, so it is on today and yesterday too.
    expect(day.jobs.map(({ id }) => id)).toEqual([job.id]);
    const week = await call<JobSchedule>(jobScheduleController, { query: { date: '2026-01-05', days: '7' } });
    expect([week.date, week.jobs.length, week.shifts.length]).toEqual(['2026-01-05', 0, 14]);
  });
});
