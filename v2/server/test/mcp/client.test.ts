import { afterAll, expect, test } from 'bun:test';

import axios from 'axios';

import { vizibble } from '@/mcp/upstream/client';

import { plant } from '../eval/plant';

/** The server answers a chart change with the whole dashboard; reading it wrong hides a saved chart. */

const saved = await (plant().api as typeof vizibble).dashboard({} as never, 'org', 'x');

const full = {
  ...saved,
  created_by: null,
  visibility: 'organisation',
  is_default: false,
  time_range: '24h',
  time_from: null,
  time_to: null,
  can_edit: true,
  updated_at: '2026-05-15T18:00:00Z',
};

const requests: string[] = [];

const before = axios.defaults.adapter;

axios.defaults.adapter = (config) => {
  requests.push(`${config.method} ${config.url}`);

  return Promise.resolve({ data: { data: full }, status: 200, statusText: '', headers: {}, config });
};

afterAll(() => {
  axios.defaults.adapter = before;
});

test('a saved chart is reported as saved', async () => {
  const who = { kind: 'mcp', userId: 'u', clientId: 'c' } as const;
  const chart = { title: 'A', type: 'line', metric_key: 'temperature', aggregation: 'avg' } as const;
  const results = [
    await vizibble.createWidget(who, 'org', 'dash', chart),
    await vizibble.updateWidget(who, 'org', 'dash', 'w', chart),
    await vizibble.updateLayout(who, 'org', 'dash', []),
  ];
  expect(results.map((r) => r.widgets.length)).toEqual([1, 1, 1]);
  expect(requests.map((r) => r.replace('/integrations/v1/organisations/org/dashboards/dash', ''))).toEqual([
    'post /widgets',
    'put /widgets/w',
    'put /layout',
  ]);
});
