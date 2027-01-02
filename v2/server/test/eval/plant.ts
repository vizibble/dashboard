import { widgetInputSchema } from '@vizibble/shared/dashboards';

/**
 * A small made-up site with known facts, standing in for the integration API. Tests check the
 * tools' figures against it, and the evaluation asks a model questions about it.
 *
 * Every device repeats the same day (UTC), so the right answers are known:
 * - Loom 1 runs 06:00-22:00, 100 pieces an hour. Loom 2 the same at 80, but stopped 10:00-14:00.
 * - Each meter rises 0.5 kWh per piece, plus 2 kWh in every hour the loom stands still.
 * - Chiller temperature is 8 °C ± 0.4, with one peak of 19 °C for one reading, 26 hours ago.
 * - The tank level sensor went silent 5 hours ago.
 */

const HOUR = 3_600_000;
const STEP = 15 * 60_000;

/** Fixed clock, on a quarter hour, so every run gives the same figures. */
export const NOW = new Date('2026-05-15T18:00:00.000Z');

export const PEAK_AT = NOW.getTime() - 26 * HOUR;
export const SILENT_FROM = NOW.getTime() - 5 * HOUR;

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const ids = {
  loom1: uuid(1),
  loom2: uuid(2),
  chiller: uuid(3),
  tank: uuid(4),
  hall: uuid(10),
  utilities: uuid(11),
  store: uuid(12),
  loomTemplate: uuid(20),
  oldTemplate: uuid(21),
  dashboard: uuid(30),
  stop: uuid(40),
  operatorList: uuid(50),
  ravi: uuid(51),
  job: uuid(60),
  reject: uuid(61),
  report: uuid(70),
  chart: uuid(80),
  alert: uuid(90),
};

const hourOf = (t: number) => new Date(t).getUTCHours();

const runs = (deviceId: string, t: number) =>
  hourOf(t) >= 6 && hourOf(t) < 22 && !(deviceId === ids.loom2 && hourOf(t) >= 10 && hourOf(t) < 14);

const perHour = (deviceId: string) => (deviceId === ids.loom1 ? 100 : 80);

type Metric = {
  key: string;
  label: string;
  unit: string;
  symbol: string;
  data_type: 'number';
  is_counter: boolean;
  adds_up: boolean;
  /** The reading at t, or for a counter how much it rose in the quarter hour from t. */
  at: (deviceId: string, t: number) => number | null;
};

const metric = (
  key: string,
  label: string,
  symbol: string,
  is_counter: boolean,
  at: Metric['at'],
): Metric => ({
  key,
  label,
  unit: symbol,
  symbol,
  data_type: 'number',
  is_counter,
  adds_up: false,
  at,
});

const pieces = metric('pieces', 'Pieces', 'pcs', true, (d, t) => (runs(d, t) ? perHour(d) / 4 : 0));
const energy = metric('energy', 'Energy meter', 'kWh', true, (d, t) => (runs(d, t) ? perHour(d) / 8 : 0.5));
const temperature = metric('temperature', 'Water temperature', '°C', false, (_d, t) =>
  t === PEAK_AT ? 19 : 8 + 0.4 * Math.sin(t / HOUR),
);
const level = metric('level', 'Level', '%', false, (_d, t) =>
  t >= SILENT_FROM ? null : 60 + 5 * Math.sin(t / (3 * HOUR)),
);

const devices = [
  { id: ids.loom1, name: 'Loom 1', location_id: ids.hall, template_name: 'Loom', metrics: [pieces, energy] },
  { id: ids.loom2, name: 'Loom 2', location_id: ids.hall, template_name: 'Loom', metrics: [pieces, energy] },
  {
    id: ids.chiller,
    name: 'Chiller',
    location_id: ids.utilities,
    template_name: 'Chiller',
    metrics: [temperature],
  },
  { id: ids.tank, name: 'Water tank', location_id: ids.utilities, template_name: 'Tank', metrics: [level] },
].map((d) => ({
  ...d,
  status: d.id === ids.tank ? ('offline' as const) : ('online' as const),
  last_seen_at: d.id === ids.tank ? new Date(SILENT_FROM) : NOW,
}));

const locations = [
  { id: ids.hall, name: 'Weaving hall', parent_id: null, can_have_children: false },
  { id: ids.utilities, name: 'Utilities', parent_id: null, can_have_children: false },
  { id: ids.store, name: 'Old store', parent_id: null, can_have_children: false },
];

const settings = {
  timezone: 'UTC',
  day_start: '06:00',
  shifts: [
    { name: 'Day', start: '06:00', end: '14:00' },
    { name: 'Evening', start: '14:00', end: '22:00' },
  ],
  logo: null,
  can_edit: true,
};

const BUCKET: Record<string, number> = {
  '1m': 60_000,
  '5m': 5 * 60_000,
  '15m': STEP,
  '1h': HOUR,
  '6h': 6 * HOUR,
  '1d': 24 * HOUR,
  '1w': 168 * HOUR,
};

type Range = { time_range?: string; time_from?: string | null; time_to?: string | null };

function resolve(range: Range) {
  const now = NOW.getTime();

  const today = Date.parse('2026-05-15T06:00:00Z');

  const days: Record<string, [number, number]> = {
    '1h': [now - HOUR, now],
    '6h': [now - 6 * HOUR, now],
    '24h': [now - 24 * HOUR, now],
    '7d': [now - 168 * HOUR, now],
    '30d': [now - 720 * HOUR, now],
    today: [today, now],
    yesterday: [today - 24 * HOUR, today],
    this_week: [Date.parse('2026-05-11T06:00:00Z'), now],
    this_month: [Date.parse('2026-05-01T06:00:00Z'), now],
    current_shift: [Date.parse('2026-05-15T14:00:00Z'), now],
    previous_shift: [today, Date.parse('2026-05-15T14:00:00Z')],
  };

  const [from, to] =
    range.time_range === 'custom'
      ? [Date.parse(range.time_from ?? ''), Date.parse(range.time_to ?? '')]
      : (days[range.time_range ?? '24h'] ?? [now - 24 * HOUR, now]);

  return { from, to: Math.min(to, now) };
}

function readings(deviceId: string, m: Metric, from: number, to: number) {
  const out: { t: number; value: number }[] = [];

  for (let t = Math.ceil(from / STEP) * STEP; t < to; t += STEP) {
    const value = m.at(deviceId, t);

    if (value !== null) {
      out.push({ t, value });
    }
  }

  return out;
}

function aggregate(values: number[], how: string) {
  if (values.length === 0) {
    return null;
  }
  const total = values.reduce((a, b) => a + b, 0);

  const by: Record<string, number> = {
    avg: total / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    count: values.length,
    latest: values.at(-1) ?? 0,
  };

  return by[how] ?? total;
}

type Query = Range & {
  id: string;
  scope: { device_ids?: string[]; location_ids?: string[]; template_ids?: string[] };
  metric_key: string;
  aggregation: string;
  mode?: string;
  bucket_size?: string;
  split_by_device?: boolean;
  compare_previous?: boolean;
};

const inScope = (scope: Query['scope']) => {
  const wanted = [...(scope.device_ids ?? []), ...(scope.location_ids ?? [])];

  return devices.filter(
    (d) => wanted.length === 0 || wanted.includes(d.id) || wanted.includes(d.location_id),
  );
};

function analyse(query: Query) {
  const { from, to } = resolve(query);

  const members = inScope(query.scope);

  const having = members.filter((d) => d.metrics.some((m) => m.key === query.metric_key));

  const found = having[0]?.metrics.find((m) => m.key === query.metric_key);

  let error: string | null = null;

  if (found?.is_counter && ['avg', 'sum'].includes(query.aggregation)) {
    error = `"${found.label}" is a running total. Use "Change over period" instead.`;
  } else if (found && !found.is_counter && query.aggregation === 'increase') {
    error = `"${found.label}" isn't a running total, so it has no change over a period.`;
  }
  const size =
    query.bucket_size && query.bucket_size !== 'auto'
      ? query.bucket_size
      : (Object.keys(BUCKET).find((k) => BUCKET[k]! >= STEP && (to - from) / BUCKET[k]! <= 240) ?? '1w');

  const width = BUCKET[size]!;

  const groups = query.split_by_device === false ? [having] : having.map((d) => [d]);

  const valuesOf = (group: typeof devices, a: number, b: number) =>
    found ? group.flatMap((d) => readings(d.id, found, a, b).map((r) => r.value)) : [];

  const label = (group: typeof devices) =>
    query.split_by_device === false
      ? { device_id: null, device_name: null }
      : { device_id: group[0]!.id, device_name: group[0]!.name };

  const series = query.mode !== 'summary' && !error;

  return {
    id: query.id,
    error,
    metric: found ?? null,
    range: { from: new Date(from), to: new Date(to), timezone: 'UTC', bucket_size: series ? size : null },
    series: series
      ? groups.map((group) => ({
          ...label(group),
          points: Array.from({ length: Math.ceil((to - from) / width) }, (_, i) => {
            const values = valuesOf(group, from + i * width, Math.min(to, from + (i + 1) * width));

            return {
              t: new Date(from + i * width),
              value: aggregate(values, query.aggregation),
              count: values.length,
            };
          }),
        }))
      : [],
    values:
      query.mode === 'summary' && !error
        ? groups.map((group) => {
            const values = valuesOf(group, from, to);

            return {
              ...label(group),
              value: aggregate(values, query.aggregation),
              t: query.aggregation === 'latest' ? new Date(to - STEP) : null,
              count: values.length,
              previous: query.compare_previous
                ? aggregate(valuesOf(group, from - (to - from), from), query.aggregation)
                : undefined,
            };
          })
        : [],
    missing: members
      .filter((d) => !having.includes(d))
      .map((d) => ({ device_id: d.id, device_name: d.name, reason: 'metric_not_in_template' as const })),
    truncated: false,
    duration_ms: 1,
  };
}

const recordedStop = {
  id: ids.stop,
  reason: 'Yarn break',
  values: [{ key: 'stop_reason', label: 'Stop reason', value: 'Yarn break' }],
  starts_at: new Date('2026-05-15T10:00:00Z'),
  ends_at: new Date('2026-05-15T14:00:00Z'),
  note: null,
};

function activity(deviceId: string, range: Range) {
  const { from, to } = resolve(range);

  const hasRule = deviceId === ids.loom1 || deviceId === ids.loom2;

  let running = 0;
  let planned = 0;
  let off = 0;

  const stops: { state: 'idle'; from: Date; to: Date; stop: typeof recordedStop | null }[] = [];

  for (let t = Math.ceil(from / STEP) * STEP; t < to; t += STEP) {
    const inShift = hourOf(t) >= 6 && hourOf(t) < 22;

    planned += inShift ? 900 : 0;
    if (runs(deviceId, t)) {
      running += 900;
      continue;
    }
    off += inShift ? 0 : 900;
    if (inShift) {
      const last = stops.at(-1);

      if (last?.to.getTime() === t) {
        last.to = new Date(t + STEP);
      } else {
        stops.push({ state: 'idle', from: new Date(t), to: new Date(t + STEP), stop: null });
      }
    }
  }
  for (const stop of stops) {
    if (stop.from.getTime() === recordedStop.starts_at.getTime()) {
      stop.stop = recordedStop;
    }
  }
  const idle = planned - running;

  const produced = (running / 3600) * perHour(deviceId);

  const availability = planned > 0 ? running / planned : null;

  // The ideal rate is 100 pieces an hour on both looms.
  const performance = running > 0 ? perHour(deviceId) / 100 : null;

  return {
    from: new Date(from),
    to: new Date(to),
    has_rule: hasRule,
    periods: [],
    totals: { running, idle, off, planned },
    produced,
    made: produced,
    rejected: 0,
    rejects_by_reason: [],
    oee: {
      availability,
      performance,
      quality: 1,
      oee: availability !== null && performance !== null ? availability * performance : null,
    },
    stops,
    losses: idle > 0 ? [{ reason: 'Yarn break', seconds: idle }] : [],
    by_context: [
      {
        key: 'operator',
        label: 'Operator',
        value: deviceId === ids.loom1 ? 'Ravi' : 'Sunil',
        running,
        produced,
        rejected: 0,
      },
    ],
  };
}

const lists = [
  {
    parameter_id: ids.operatorList,
    key: 'operator',
    label: 'Operator',
    recorded_on: 'job',
    in_use: true,
    fills: [],
    options: [{ id: ids.ravi, name: 'Ravi', values: [] }],
  },
  {
    parameter_id: uuid(52),
    key: 'stop_reason',
    label: 'Stop reason',
    recorded_on: 'stop',
    in_use: true,
    fills: [],
    options: ['Yarn break', 'Power cut'].map((name, i) => ({ id: uuid(53 + i), name, values: [] })),
  },
];

const jobRun = {
  id: uuid(61),
  device_id: ids.loom1,
  device_name: 'Loom 1',
  started_at: new Date('2026-05-15T06:00:00Z'),
  ended_at: null,
  rejects: [
    {
      id: ids.reject,
      at: new Date('2026-05-15T09:00:00Z'),
      quantity: 5,
      values: [],
      operator: null,
      by: 'Asha',
    },
  ],
  changes: [],
  values: [{ key: 'operator', label: 'Operator', value: 'Ravi' }],
};

const job = {
  id: ids.job,
  status: 'running',
  device_id: ids.loom1,
  device_name: 'Loom 1',
  planned_start: null,
  planned_end: null,
  created_by: 'Asha',
  values: jobRun.values,
  runs: [jobRun],
};

const templates = [
  { id: ids.loomTemplate, name: 'Loom', description: null, parameter_count: 2, device_count: 2 },
  { id: ids.oldTemplate, name: 'Old press', description: null, parameter_count: 1, device_count: 0 },
];

/** A chart as the website saved it, with settings Vera must not lose. */
const chart = {
  id: ids.chart,
  dashboard_id: ids.dashboard,
  title: 'Chiller water',
  type: 'line',
  metric_key: 'temperature',
  aggregation: 'avg',
  bucket_size: '1h',
  split_by_device: true,
  compare_previous: false,
  time_range: null,
  time_from: null,
  time_to: null,
  sources: [{ device_id: ids.chiller, location_id: null, template_id: null }],
  decimals: 1,
  show_unit: true,
  show_legend: false,
  color: '#1f77b4',
  min_value: 0,
  max_value: 25,
  true_label: null,
  false_label: null,
  thresholds: [{ value: 12, color: '#ff0000', label: 'Too warm' }],
  x: 0,
  y: 0,
  width: 8,
  height: 3,
};

const dashboard = {
  id: ids.dashboard,
  name: 'Night dashboard',
  description: null,
  scope: 'organisation',
  location_id: null,
  device_id: null,
  template_id: null,
  widgets: [chart],
};

const alert = {
  id: ids.alert,
  name: 'Chiller warm',
  enabled: true,
  metric_key: 'temperature',
  operator: 'above',
  threshold: 12,
  frequency: 'instant',
  calculation: 'latest',
  sources: [{ device_id: ids.chiller }],
  recipients: ['asha@example.com'],
  recipient_count: 1,
  firing_count: 0,
  last_triggered_at: null,
};

const report = {
  id: ids.report,
  name: 'Daily output',
  subject: 'Daily output',
  enabled: true,
  frequency: 'daily',
  send_time: '07:00',
  weekdays: [],
  day_of_month: null,
  period: 'yesterday',
  recipients: [{ email: 'asha@example.com' }],
  next_run_at: null,
  last_run: null,
  dashboard_id: ids.dashboard,
  message: null,
};

export type Change = { operation: string; args: unknown[] };

const byId = <T extends { id: string }>(rows: T[], id: string) => {
  const row = rows.find((r) => r.id === id);

  return row ? Promise.resolve(row) : Promise.reject(new Error('not found'));
};

/** The API, plus the changes asked of it. A change is recorded, never applied. */
export function plant() {
  const changes: Change[] = [];

  /** Charts added so far, per dashboard: the server answers each addition with the whole dashboard. */
  const added = new Map<string, unknown[]>();

  const addChart = (dashboardId: string, body: { width?: number; height?: number }) => {
    const saved = dashboardId === ids.dashboard ? dashboard.widgets : [];

    const extra = added.get(dashboardId) ?? [];

    extra.push({ ...body, id: uuid(200 + extra.length), x: 0, y: 100 + extra.length });
    added.set(dashboardId, extra);

    return { ...dashboard, id: dashboardId, widgets: [...saved, ...extra] };
  };

  const reads: Record<string, (...args: never[]) => Promise<unknown>> = {
    me: () =>
      Promise.resolve({
        user: { name: 'Asha', email: 'asha@example.com' },
        default_organisation_id: 'org',
        organisations: [{ id: 'org', name: 'Asha Textiles', role: 'admin', timezone: 'UTC' }],
      }),
    devices: (_d: unknown, _o: string, filter?: { locationId?: string }) =>
      Promise.resolve({
        devices: devices.filter((d) => !filter?.locationId || d.location_id === filter.locationId),
        truncated: false,
      }),
    device: (_d: unknown, _o: string, id: string) => byId(devices, id),
    locations: () => Promise.resolve(locations),
    location: (_d: unknown, _o: string, id: string) => byId(locations, id),
    templates: () => Promise.resolve(templates),
    template: (_d: unknown, _o: string, id: string) => byId(templates, id),
    dashboards: () => Promise.resolve([dashboard]),
    dashboard: () => Promise.resolve(dashboard),
    reports: () => Promise.resolve([report]),
    report: () => Promise.resolve(report),
    alerts: () => Promise.resolve([alert]),
    alert: () => Promise.resolve(alert),
    parameters: () => Promise.resolve([]),
    settings: () => Promise.resolve(settings),
    pickLists: () => Promise.resolve(lists),
    jobs: () => Promise.resolve([job]),
    job: () => Promise.resolve(job),
    deviceContext: () => Promise.resolve({ current: [], stop: [], reject: [], changes: [] }),
    metrics: (_d: unknown, _o: string, scope: Query['scope']) =>
      Promise.resolve([
        ...new Map(
          inScope(scope).flatMap((d) => d.metrics.map((m) => [m.key, { ...m, device_count: 1 }])),
        ).values(),
      ]),
    analytics: (_d: unknown, _o: string, queries: Query[]) =>
      Promise.resolve({ timezone: 'UTC', results: queries.map(analyse) }),
    activity: (_d: unknown, _o: string, id: string, range: Range) => Promise.resolve(activity(id, range)),
  };

  const answers: Record<string, unknown> = {
    updateWidget: dashboard,
    updateLayout: dashboard,
    createAlert: alert,
    updateAlert: alert,
    createReport: report,
    updateReport: report,
    updateSettings: settings,
    updateStop: recordedStop,
    createJobs: [job],
    startJob: job,
    updateJobRun: job,
    createStop: recordedStop,
    deleteJobReject: { ...job, runs: [{ ...jobRun, rejects: [] }] },
    duplicateReport: { ...report, name: 'Daily output (copy)', enabled: false },
  };

  const api = new Proxy(reads, {
    get: (target, operation: string) =>
      target[operation] ??
      ((_d: unknown, _o: string, ...args: unknown[]) => {
        changes.push({ operation, args });

        if (operation === 'updateWidget') {
          widgetInputSchema.parse(args[2]);
        }
        if (operation === 'createWidget') {
          return Promise.resolve(addChart(args[0] as string, widgetInputSchema.parse(args[1])));
        }

        return Promise.resolve(answers[operation] ?? { id: uuid(99), name: 'Saved' });
      }),
  });

  return { api: api as never, changes };
}
