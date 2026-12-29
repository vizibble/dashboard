import { afterAll, beforeAll, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';

import { modules } from '@/mcp/modules';
import { packRows } from '@/mcp/modules/dashboards/widgets';

import { ids, NOW, plant } from '../eval/plant';

/** Dashboards, email reports and alerts made, changed and removed from a description. */

const tools = new Map(modules.flatMap((m) => m.tools).map((t) => [t.name, t]));

let site = plant();

const context = () => ({
  channel: 'mcp' as const,
  userId: 'u',
  delegation: { kind: 'mcp' as const, userId: 'u', clientId: 'c' },
  api: site.api,
});

const run = async (name: string, input: unknown) =>
  JSON.parse(JSON.stringify(await tools.get(name)!.execute(input, context())));

const sentence = (name: string, input: unknown) => tools.get(name)!.describeChange(input, context());

const sent = (operation: string) => site.changes.filter((c) => c.operation === operation).map((c) => c.args);

beforeAll(() => void setSystemTime(NOW));
afterAll(() => void setSystemTime());
beforeEach(() => {
  site = plant();
});

describe('dashboards', () => {
  const hall = {
    name: 'Weaving',
    scope: 'location',
    location_id: ids.hall,
    widgets: [
      { type: 'kpi', metric_key: 'pieces' },
      { type: 'kpi', metric_key: 'energy' },
      { type: 'oee' },
      { metric_key: 'pieces', type: 'bar', bucket_size: '1d' },
      { metric_key: 'energy' },
    ],
  };

  test('a whole dashboard in one go, with fitting calculations and rows', async () => {
    const { created } = await run('create_dashboard', hall);
    expect(created.widgets.map((w: { title: string }) => w.title)).toEqual([
      'Pieces',
      'Energy meter',
      'OEE',
      'Pieces',
      'Energy meter',
    ]);
    expect(created.not_added).toBeUndefined();
    expect(sent('createWidget').map(([, w]) => (w as { aggregation: string }).aggregation)).toEqual([
      'increase',
      'increase',
      'latest',
      'increase',
      'increase',
    ]);
    const [[, layout]] = sent('updateLayout') as [[string, { x: number; y: number }[]]];
    expect(layout.map((w) => [w.x, w.y])).toEqual([
      [0, 0],
      [3, 0],
      [6, 0],
      [0, 2],
      [6, 2],
    ]);
  });

  test('the approval names the place and every chart', async () => {
    const text = await sentence('create_dashboard', hall);
    expect(text).toContain('every device in Weaving hall');
    expect(text).toContain('Pieces (kpi, increase of pieces)');
    expect(text).toContain('OEE (oee)');
    expect(text).not.toContain('00000000-');
  });

  test('creates nothing when a chart cannot work, and says everything that is wrong', async () => {
    const widgets = [
      { metric_key: 'pieces' },
      { metric_key: 'pressure' },
      { type: 'gauge', metric_key: 'energy', aggregation: 'avg' },
      { type: 'kpi' },
    ];
    const error = (await run('create_dashboard', { ...hall, widgets }).catch((e: Error) => e)) as Error;
    expect(error.message).toContain('pressure');
    expect(error.message).toContain("gauge can't show avg of energy");
    expect(error.message).toContain('needs a metric_key');
    expect(site.changes).toEqual([]);
  });

  test('new charts go below what is there', async () => {
    await run('add_dashboard_widget', {
      dashboard_id: ids.dashboard,
      widgets: [{ metric_key: 'level' }, { metric_key: 'pieces' }],
    });
    const [[, layout]] = sent('updateLayout') as [[string, { id: string; x: number; y: number }[]]];
    expect(layout.map((w) => [w.x, w.y])).toEqual([
      [0, 0],
      [0, 3],
      [6, 3],
    ]);
    expect(layout[0]!.id).toBe(ids.chart);
  });

  test('editing one thing keeps the colours, limits, size and source set on the website', async () => {
    await run('update_dashboard_widget', {
      dashboard_id: ids.dashboard,
      widget_id: ids.chart,
      title: 'Chiller',
    });
    const [[, , body]] = sent('updateWidget') as [[string, string, object]];
    expect(body).toMatchObject({
      title: 'Chiller',
      type: 'line',
      aggregation: 'avg',
      bucket_size: '1h',
      color: '#1f77b4',
      compare_previous: false,
      show_legend: false,
      max_value: 25,
      width: 8,
      height: 3,
      sources: [{ device_id: ids.chiller }],
      thresholds: [{ value: 12, color: '#ff0000', label: 'Too warm' }],
    });
  });

  test('changing the type picks a calculation that fits it', async () => {
    const change = { dashboard_id: ids.dashboard, widget_id: ids.chart, type: 'gauge' };
    expect(await sentence('update_dashboard_widget', change)).toContain(
      'change "Chiller water" to Chiller water (gauge, latest of temperature)',
    );
    await run('update_dashboard_widget', change);
    expect(sent('updateWidget')[0]![2]).toMatchObject({ aggregation: 'latest', max_value: 25 });
  });

  test('rows never pass 12 columns', () => {
    const rows = packRows([8, 6, 6, 3].map((width, i) => ({ id: String(i), x: 0, y: 0, width, height: 2 })));
    expect(rows.map((w) => [w.x, w.y])).toEqual([
      [0, 0],
      [0, 2],
      [6, 2],
      [0, 4],
    ]);
  });
});

describe('approvals for reports and alerts say what will be true', () => {
  test.each([
    [
      'create_report',
      { name: 'Night', frequency: 'weekly', send_time: '08:00', weekdays: [1], dashboard_id: ids.dashboard },
      ['weekly on Mon at 08:00', 'dashboard "Night dashboard" for previous week', 'asha@example.com'],
    ],
    [
      'update_report',
      { report_id: ids.report, send_time: '18:00' },
      ['daily at 18:00 instead of daily at 07:00'],
    ],
    [
      'create_alert',
      { name: 'Low tank', metric_key: 'level', operator: 'below', threshold: 20, device_ids: [ids.tank] },
      ['below 20', 'watching Water tank'],
    ],
    ['update_alert', { alert_id: ids.alert, threshold: 15 }, ['above 12', 'above 15']],
    ['update_alert', { alert_id: ids.alert, location_ids: [ids.hall] }, ['every device in Weaving hall']],
  ])('%s', async (name, input, expected) => {
    const text = await sentence(name, input);
    for (const part of expected) {
      expect(text).toContain(part);
    }
  });

  test('an alert edit sends only what changed, and what must follow from it', async () => {
    await run('update_alert', { alert_id: ids.alert, threshold: 15 });
    await run('update_alert', { alert_id: ids.alert, frequency: 'daily' });
    expect(sent('updateAlert').map(([, body]) => body)).toEqual([
      { threshold: 15 },
      { frequency: 'daily', calculation: 'avg' },
    ]);
  });
});
