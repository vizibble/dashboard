import { afterAll, beforeAll, describe, expect, mock, test } from 'bun:test';
import { sql } from 'drizzle-orm';
import type { Request, Response } from 'express';

import {
  createJobCardController,
  deleteJobCardController,
  updateJobCardController,
} from '@/controllers/job-cards.controllers';
import { createOptionController } from '@/controllers/lists.controllers';
import { ingestTelemetryController } from '@/controllers/telemetry.controllers';
import {
  createTemplateController,
  createUnitController,
  replaceTemplateParametersController,
  updateTemplateController,
} from '@/controllers/templates.controllers';
import { db } from '@/db/client';
import { deviceActivity } from '@/lib/activity/device-activity';
import { hashKey } from '@/lib/core/keys';

// The alert queue needs Redis, which these figures don't.
void mock.module('@/lib/alerts/alert-schedule', () => ({
  enqueueInstantAlertCheck: () => Promise.resolve(),
}));

/**
 * Units from the item to the figures, on a real database. It writes, so it only runs where the
 * database is a throwaway: the pipeline's, or one named with TEST_DATABASE=1.
 */
const enabled = Boolean(process.env.CI ?? process.env.TEST_DATABASE);

const org = crypto.randomUUID();
const user = crypto.randomUUID();
const device = crypto.randomUUID();
const place = crypto.randomUUID();

const MINUTE = 60_000;
const START = Math.floor(Date.now() / MINUTE) * MINUTE - 360 * MINUTE;
const at = (minute: number) => new Date(START + minute * MINUTE).toISOString();

type Handler = (req: Request, res: Response) => Promise<unknown>;

async function call<T = { id: string }>(
  handler: Handler,
  body: unknown,
  params: Record<string, string> = {},
) {
  let data: unknown;
  const res = {
    status: () => res,
    json: (value: { data: unknown }) => void (data = value.data),
    end: () => undefined,
  };
  await handler(
    { organisationId: org, userId: user, params, query: {}, body, get: () => device } as unknown as Request,
    res as unknown as Response,
  );

  return data as T;
}

/** Turns (or anything) sent once a minute, for minutes [from, to). */
const send = (key: string, from: number, to: number, value: (minute: number) => number) =>
  call(
    ingestTelemetryController,
    Array.from({ length: to - from }, (_, i) => ({ at: at(from + i), values: { [key]: value(from + i) } })),
  );

const total = async (key: string, from = 0, to = 360) => {
  const [row] = await db.execute<{ total: number | null }>(sql`
    select sum(value_numeric) as total from telemetry where device_id = ${device} and metric_key = ${key}
      and timestamp >= ${at(from)}::timestamptz and timestamp < ${at(to)}::timestamptz`);

  return row?.total == null ? null : Math.round(Number(row.total) * 1000) / 1000;
};

const idOf = async (key: string) => {
  const [row] = await db.execute<{ id: string }>(sql`
    select id from parameters where key = ${key} and (organization_id is null or organization_id = ${org})`);

  return row!.id;
};

const addItem = async (name: string, values: Record<string, number>) =>
  call(createOptionController, {
    parameter_id: await idOf('item'),
    name,
    values: Object.entries(values).map(([key, value]) => ({ key, value })),
  });

const unit = async (label: string, base: string) =>
  call(createUnitController, { label, base_id: await idOf(base), filled_by: await idOf('item') });

const startJob = (item: string, minute: number) =>
  call(createJobCardController, {
    device_id: device,
    started_at: at(minute),
    values: [{ key: 'item', value: item }],
  });

const endJob = (id: string, minute: number) =>
  call(updateJobCardController, { ended_at: at(minute) }, { jobCardId: id });

describe.skipIf(!enabled)('units of what is made', () => {
  let template: { id: string; parameters: { key: string }[] };
  let first: { id: string };

  beforeAll(async () => {
    await db.execute(sql`insert into organization (id, name, slug) values (${org}, 'Mill', ${org})`);
    await db.execute(
      sql`insert into "user" (id, name, email, email_verified) values (${user}, 'Asha', ${`${user}@example.com`}, true)`,
    );
    await db.execute(
      sql`insert into locations (id, organization_id, name) values (${place}, ${org}, 'Hall')`,
    );
    await unit('Kg', 'count');
    await unit('Piece', 'count');
    await unit('Roll', 'kg');
    await addItem('Collar', { kg_size: 90, piece_size: 12, roll_size: 25 });
    await addItem('Rib', { kg_size: 45, roll_size: 20 });
    template = await call(createTemplateController, {
      name: 'Knitting',
      parameters: [{ key: 'count' }, { key: 'roll' }, { key: 'piece' }],
    });
    await db.execute(sql`
      insert into devices (id, name, organization_id, location_id, template_id, device_key)
      values (${device}, 'Knitting 1', ${org}, ${place}, ${template.id}, ${hashKey(device)})`);
  });

  afterAll(async () => {
    await db.execute(sql`delete from telemetry where device_id = ${device}`);
    await db.execute(sql`delete from job_cards where organization_id = ${org}`);
    await db.execute(sql`delete from devices where organization_id = ${org}`);
    await db.execute(sql`delete from organization where id = ${org}`);
    await db.execute(sql`delete from "user" where id = ${user}`);
  });

  test('a template gets everything its units need', () => {
    expect(template.parameters.map((p) => p.key).sort()).toEqual(
      ['count', 'item', 'kg', 'kg_size', 'piece', 'piece_size', 'roll', 'roll_size'].sort(),
    );
  });

  test('one item is counted in kg, pieces and rolls at once', async () => {
    first = await startJob('Collar', 0);
    await send('count', 0, 60, () => 90);
    expect([await total('kg'), await total('piece'), await total('roll')]).toEqual([60, 450, 2.4]);
  });

  test('the next item uses its own numbers, and what it lacks stays empty', async () => {
    await endJob(first.id, 60);
    await startJob('Rib', 60);
    await send('count', 60, 120, () => 90);
    expect(await total('kg', 0, 60)).toBe(60);
    expect([await total('kg', 60, 120), await total('roll', 60, 120)]).toEqual([120, 6]);
    expect(await total('piece', 60, 120)).toBeNull();
  });

  test('sending the same readings again counts nothing twice', async () => {
    await send('count', 60, 120, () => 90);
    expect(await total('kg', 60, 120)).toBe(120);
  });

  test('output and OEE count in the chosen unit', async () => {
    await call(
      updateTemplateController,
      { run_metric_key: 'count', run_rule: 'above', run_threshold: 0, output_metric_key: 'kg' },
      { templateId: template.id },
    );
    const range = { from: new Date(at(0)), to: new Date(at(120)) };
    const activity = await deviceActivity(org, device, range, null);
    expect(activity.produced).toBeCloseTo(180, 5);
    expect(
      activity.by_context
        .filter((row) => row.key === 'item')
        .map((row) => [row.value, row.produced])
        .sort(),
    ).toEqual([
      ['Collar', 60],
      ['Rib', 120],
    ]);
  });

  test('correcting the item of a finished job works that job out again, and only that one', async () => {
    await call(updateJobCardController, { values: [{ key: 'item', value: 'Rib' }] }, { jobCardId: first.id });
    expect([await total('kg', 0, 60), await total('piece', 0, 60)]).toEqual([120, null]);
    expect(await total('kg', 60, 120)).toBe(120);
  });

  test('a job entered late fills in what was made before it was entered', async () => {
    await call(deleteJobCardController, {}, { jobCardId: first.id });
    expect(await total('kg', 0, 60)).toBeNull();
    await enterLate('Collar', 0, 60);
    expect(await total('kg', 0, 60)).toBe(60);
  });

  test('a running total is counted by its rise, also when a reading arrives late', async () => {
    await unit('Batch', 'energy');
    const { id } = await addItem('Dye', { batch_size: 10, kg_size: 1 });
    expect(id).toBeDefined();
    await call(
      replaceTemplateParametersController,
      { parameters: ['count', 'kg', 'batch', 'energy'].map((key) => ({ key })) },
      { templateId: template.id },
    );
    const [running] = await db.execute<{ id: string }>(
      sql`select id from job_cards where device_id = ${device} and ended_at is null`,
    );
    await endJob(running!.id, 200);
    await startJob('Dye', 200);
    await send('energy', 200, 203, (m) => 1000 + (m - 200) * 20);
    await send('energy', 210, 211, () => 1100);
    expect(await total('batch', 200)).toBe(10);
    // The one in between arrives last: the total made must not change.
    await send('energy', 205, 206, () => 1070);
    expect(await total('batch', 200)).toBe(10);
    // The meter restarts from zero.
    await send('energy', 220, 221, () => 30);
    expect(await total('batch', 200)).toBe(13);
  });

  test('refuses units that lead back to themselves or to something that does not add up', async () => {
    await expect(unit('Kg', 'count')).rejects.toThrow('already a field');
    await expect(unit('Degree', 'temperature')).rejects.toThrow('adds up');
    const back = { label: 'Kg', base_id: await idOf('roll'), filled_by: await idOf('item'), replace: true };
    await expect(call(createUnitController, back)).rejects.toThrow('itself');
  });
});

/** A job entered after the fact, before the one that follows it. */
async function enterLate(item: string, from: number, to: number) {
  const id = crypto.randomUUID();
  await db.execute(sql`
    insert into job_cards (id, organization_id, device_id, started_at, ended_at, created_by, status)
    values (${id}, ${org}, ${device}, ${at(from)}::timestamptz, ${at(to)}::timestamptz, ${user}, 'ended')`);
  await call(updateJobCardController, { values: [{ key: 'item', value: item }] }, { jobCardId: id });
}
