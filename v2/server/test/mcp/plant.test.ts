import { afterAll, beforeAll, describe, expect, setSystemTime, test } from 'bun:test';

import { modules } from '@/mcp/modules';

import { ids, NOW, PEAK_AT, plant } from '../eval/plant';

const tools = new Map(modules.flatMap((m) => m.tools).map((t) => [t.name, t]));

const { api, changes } = plant();

const context = {
  channel: 'mcp' as const,
  userId: 'u',
  delegation: { kind: 'mcp' as const, userId: 'u', clientId: 'c' },
  api,
};

const run = async (name: string, input: unknown) =>
  JSON.parse(JSON.stringify(await tools.get(name)!.execute(input, context)));

const describeChange = (name: string, input: unknown) => tools.get(name)!.describeChange(input, context);

beforeAll(() => void setSystemTime(NOW));
afterAll(() => void setSystemTime());

describe('analysis over a known plant', () => {
  test('statistics keep the true peak that an hourly average hides', async () => {
    const stats = await run('series_stats', {
      device_id: ids.chiller,
      metric_key: 'temperature',
      period: '7d',
      bucket_size: '1h',
    });
    expect(stats.maximum).toBe(19);
    expect(stats.mean).toBeCloseTo(8, 0);
    expect(stats.total).toBeUndefined();
  });

  test('a running total is measured by its rise', async () => {
    const stats = await run('series_stats', {
      device_id: ids.loom1,
      metric_key: 'pieces',
      period: '24h',
      bucket_size: '1h',
    });
    expect(stats.total).toBe(1600);
    expect(stats.maximum).toBe(100);
  });

  test('finds the peak and the silence across a location, and nothing else', async () => {
    const { findings } = await run('find_unusual', { location_id: ids.utilities, period: '7d' });
    expect(
      findings.map((f: { device_name: string; what: string }) => [f.device_name, f.what]).sort(),
    ).toEqual([
      ['Chiller', 'high'],
      ['Water tank', 'gap'],
    ]);
    const peak = findings.find((f: { what: string }) => f.what === 'high');
    expect(peak.value).toBe(19);
    expect(Date.parse(peak.from)).toBeLessThanOrEqual(PEAK_AT);
    expect(Date.parse(peak.to)).toBeGreaterThan(PEAK_AT);
  });

  test('works out energy per piece for each device', async () => {
    const { devices } = await run('relate_metrics', {
      device_ids: [ids.loom1, ids.loom2],
      x_metric_key: 'energy',
      y_metric_key: 'pieces',
      period: '24h',
    });
    const [worst, best] = devices;
    // Loom 2: 960 pieces, 480 kWh + 12 still hours at 2 kWh. Loom 1: 1600 pieces, 800 + 8 × 2.
    expect([worst.device_name, worst.x_per_y]).toEqual(['Loom 2', 0.525]);
    expect([best.device_name, best.x_per_y]).toEqual(['Loom 1', 0.51]);
    expect(best.correlation).toBeGreaterThan(0.95);
  });

  test('ranks devices, against the same hours yesterday', async () => {
    const { rows, devices_without_running_rule: without } = await run('compare_performance', {
      device_ids: [ids.loom2, ids.loom1, ids.chiller],
      compare_previous: true,
    });
    expect(rows.map((r: { device_name: string }) => r.device_name)).toEqual(['Loom 1', 'Loom 2']);
    expect(rows[1]).toMatchObject({ running_hours: 8, produced: 640, oee_percent: 53.4 });
    expect(rows[1].previous).toMatchObject({ from: '2026-05-14T06:00:00.000Z', produced: 640 });
    expect(without).toEqual(['Chiller']);
  });

  test('adds up shifts, days and operators', async () => {
    const both = [ids.loom1, ids.loom2];
    const shifts = await run('compare_performance', { device_ids: both, group_by: 'shift', days: 1 });
    expect(shifts.rows.map((r: { shift: string; produced: number }) => [r.shift, r.produced])).toEqual([
      ['Day', 800 + 320],
      ['Evening', 400 + 320],
    ]);
    const days = await run('compare_performance', { device_ids: both, group_by: 'day', days: 3 });
    expect(days.rows.map((r: { day: string }) => r.day)).toEqual(['2026-05-13', '2026-05-14', '2026-05-15']);
    const people = await run('compare_performance', {
      device_ids: both,
      group_by: 'context',
      context_key: 'operator',
    });
    expect(people.rows[0]).toMatchObject({ operator: 'Ravi', produced: 1200 });
  });

  test('refuses a comparison too big for the API limit', async () => {
    await expect(
      run('compare_performance', { location_id: ids.hall, group_by: 'shift', days: 14, period: undefined }),
    ).resolves.toBeDefined();
    await expect(
      run('compare_performance', { device_ids: Object.values(ids).slice(0, 4), group_by: 'shift', days: 14 }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  });

  test('long history comes as highlights unless asked in full', async () => {
    const input = { device_id: ids.chiller, metric_key: 'temperature', period: '24h', bucket_size: '15m' };
    const short = await run('get_telemetry', input);
    expect(short.points).toBeUndefined();
    expect(short.highlights).toBeDefined();
    expect((await run('get_telemetry', { ...input, detail: 'full' })).points.length).toBe(96);
  });
});

describe('approvals name what changes, never an id', () => {
  test.each([
    ['delete_device', { device_id: ids.tank }, 'Water tank'],
    ['delete_location', { location_id: ids.store }, 'Old store'],
    ['delete_template', { template_id: ids.oldTemplate }, 'Old press'],
    ['delete_dashboard', { dashboard_id: ids.dashboard }, 'Night dashboard'],
    ['update_location', { location_id: ids.store, name: 'New store' }, 'New store'],
    ['save_list_entry', { list_key: 'operator', name: 'Meena' }, 'Meena'],
    ['save_list_entry', { list_key: 'operator', entry_id: ids.ravi, name: 'Ravi K' }, 'Past records'],
    ['delete_list_entry', { list_key: 'operator', entry_id: ids.ravi }, 'Ravi'],
    ['update_stop', { device_id: ids.loom2, stop_id: ids.stop, note: 'x' }, 'Yarn break'],
    ['delete_stop', { device_id: ids.loom2, stop_id: ids.stop }, 'Loom 2'],
    ['delete_job_reject', { job_id: ids.job, reject_id: ids.reject }, '5 rejected'],
    ['delete_job', { job_id: ids.job }, 'Loom 1'],
    ['create_jobs', { jobs: [{ device_id: ids.loom1, values: [] }] }, 'Loom 1'],
    ['start_job', { job_id: ids.job }, 'Loom 1'],
    ['update_job', { job_id: ids.job, ended_at: '2026-05-15T17:00:00Z' }, 'end it at'],
    ['duplicate_report', { report_id: ids.report }, 'Daily output'],
    ['update_organisation_settings', { timezone: 'Asia/Kolkata' }, 'Asia/Kolkata'],
  ])('%s', async (name, input, expected) => {
    const sentence = await describeChange(name, input);
    expect(sentence).toContain(expected);
    expect(sentence).not.toContain('00000000-');
    await run(name, input);
  });

  test('every change reached the API once', () => {
    expect(changes.length).toBe(17);
  });

  test('editing a list entry keeps what it sets unless told otherwise', () => {
    expect(changes.find((c) => c.operation === 'updateListEntry')?.args[1]).toEqual({
      name: 'Ravi K',
      values: [],
    });
  });
});
