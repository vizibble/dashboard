import {
  aggregationsByWidget,
  dataTypesByWidget,
  isCompatible,
  type Aggregation,
  type WidgetType,
} from '@vizibble/shared/dashboards';
import { z } from 'zod';

import { ToolError, type ToolContext } from '@/mcp/server/define-tool';
import { metricKeyInput, nameInput, timeRangeInput, toToolError } from '@/mcp/server/results';
import {
  aggregations,
  bucketSizes,
  widgetTypes,
  type DashboardDetail,
  type MetricInfo,
  type WidgetInput,
} from '@/mcp/upstream/schemas';

/** Turns a described chart into a complete widget: sensible defaults, checked before anything is saved. */

export const MAX_WIDGETS = 12;

const RULE_TYPES: readonly WidgetType[] = ['status', 'activity', 'oee', 'losses', 'breakdown'];

/** Columns of 12 and rows, as on the website. */
const SIZE: Record<WidgetType, { width: number; height: number }> = {
  kpi: { width: 3, height: 1 },
  gauge: { width: 3, height: 2 },
  donut: { width: 4, height: 2 },
  line: { width: 6, height: 2 },
  bar: { width: 6, height: 2 },
  state: { width: 6, height: 2 },
  table: { width: 6, height: 2 },
  status: { width: 4, height: 2 },
  oee: { width: 4, height: 2 },
  losses: { width: 6, height: 2 },
  activity: { width: 6, height: 2 },
  breakdown: { width: 6, height: 2 },
};

export const widgetFields = {
  title: nameInput.optional().describe("Omit to use the metric's name."),
  type: z
    .enum(widgetTypes)
    .optional()
    .describe(
      'Now: kpi (number), gauge, donut (shares). Over time: line, bar, state (on/off or text). Also table. status, activity (timeline), oee, losses (top stop reasons) and breakdown (by operator or item) need a running rule on the template and no metric_key. Omit to fit the metric.',
    ),
  metric_key: metricKeyInput.optional(),
  aggregation: z
    .enum(aggregations)
    .optional()
    .describe("Omit to fit the chart. 'increase' is change over the period, for running totals only."),
  bucket_size: z.enum(bucketSizes).optional().describe('line and bar only, e.g. 1d for one bar a day.'),
  time_range: timeRangeInput.exclude(['custom']).optional().describe("Omit to follow the dashboard's range."),
  split_by_device: z
    .boolean()
    .optional()
    .describe('One value or line per device (default), or one combined.'),
  device_ids: z.array(z.uuid()).max(20).optional(),
  location_ids: z.array(z.uuid()).max(10).optional().describe('Includes sub-locations.'),
  template_ids: z
    .array(z.uuid())
    .max(10)
    .optional()
    .describe("Omit all three to follow the dashboard's own scope."),
  thresholds: z
    .array(
      z
        .object({
          value: z.number(),
          color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
          label: z.string().max(60).optional(),
        })
        .strict(),
    )
    .max(10)
    .optional()
    .describe('Colour from a value up, e.g. red from 80.'),
  min_value: z.number().optional(),
  max_value: z.number().optional(),
  decimals: z.number().int().min(0).max(6).optional(),
  width: z.number().int().min(1).max(12).optional().describe('Columns of 12.'),
  height: z.number().int().min(1).max(8).optional().describe('Rows.'),
};

export const widgetItem = z.object(widgetFields).strict();

export type WidgetItem = z.infer<typeof widgetItem>;

type Scope = { device_ids: string[]; location_ids: string[]; template_ids: string[] };

const sourcesOf = (item: WidgetItem) => [
  ...(item.device_ids ?? []).map((device_id) => ({ device_id })),
  ...(item.location_ids ?? []).map((location_id) => ({ location_id })),
  ...(item.template_ids ?? []).map((template_id) => ({ template_id })),
];

const hasSources = (item: WidgetItem) => Boolean(item.device_ids ?? item.location_ids ?? item.template_ids);

const suitsCounter = (aggregation: Aggregation, isCounter: boolean) =>
  isCounter ? aggregation !== 'sum' && aggregation !== 'avg' : aggregation !== 'increase';

const fits = (type: WidgetType, metric: MetricInfo, aggregation: Aggregation) =>
  isCompatible(type, metric.data_type, aggregation) && suitsCounter(aggregation, metric.is_counter);

function defaultAggregation(type: WidgetType, metric: MetricInfo): Aggregation {
  // Amounts since the last report: their sum is what was made.
  if (metric.adds_up && fits(type, metric, 'sum')) {
    return 'sum';
  }
  const order: Aggregation[] = ['line', 'bar'].includes(type)
    ? ['avg', 'increase', 'raw', 'count']
    : ['increase', 'latest', 'raw'];

  return order.find((aggregation) => fits(type, metric, aggregation)) ?? 'latest';
}

/** What one widget will be, or why it can't. */
function complete(item: WidgetItem, metrics: MetricInfo[]): WidgetInput | string {
  const isRule = item.type !== undefined && RULE_TYPES.includes(item.type);

  const numeric = metrics.find((m) => m.data_type === 'number' || m.data_type === 'integer');

  // Rule widgets ignore the metric, but every saved widget names one.
  const fallback = isRule ? (numeric ?? metrics[0]) : undefined;

  const metric = item.metric_key ? metrics.find((m) => m.key === item.metric_key) : fallback;

  const name = item.title ?? item.metric_key ?? item.type ?? 'widget';

  if (!metric) {
    const known = metrics.slice(0, 30).map((m) => m.key);

    return item.metric_key
      ? `"${name}": no device there records ${item.metric_key}. Recorded: ${known.join(', ') || 'nothing'}.`
      : `"${name}": needs a metric_key. Recorded: ${known.join(', ') || 'nothing'}.`;
  }
  const isText = metric.data_type === 'boolean' || metric.data_type === 'string';

  const type = item.type ?? (isText ? 'state' : 'line');

  const aggregation = item.aggregation ?? (isRule ? 'latest' : defaultAggregation(type, metric));

  if (!isRule && !fits(type, metric, aggregation)) {
    const allowed = aggregationsByWidget[type].filter((a) => fits(type, metric, a));

    return dataTypesByWidget[type].includes(metric.data_type)
      ? `"${name}": ${type} can't show ${aggregation} of ${metric.key}. Possible: ${allowed.join(', ')}.`
      : `"${name}": ${type} can't show ${metric.key}, a ${metric.data_type} metric.`;
  }

  return {
    title: item.title ?? (isRule ? ruleTitle(type) : metric.label),
    type,
    metric_key: metric.key,
    aggregation,
    bucket_size: item.bucket_size,
    time_range: item.time_range ?? null,
    split_by_device: item.split_by_device,
    sources: sourcesOf(item),
    thresholds: item.thresholds,
    min_value: item.min_value,
    max_value: item.max_value,
    decimals: item.decimals,
    width: item.width ?? SIZE[type].width,
    height: item.height ?? SIZE[type].height,
  };
}

const ruleTitle = (type: WidgetType) =>
  type === 'oee' ? 'OEE' : `${type.charAt(0).toUpperCase()}${type.slice(1)}`;

/** Every widget completed and checked. All problems come back at once, before anything is created. */
export async function prepareWidgets(
  ctx: ToolContext,
  organisationId: string,
  dashboard: Scope,
  items: WidgetItem[],
) {
  // Widgets usually share one scope, so each scope is asked for once.
  const metricsOf = new Map<string, Promise<MetricInfo[]>>();

  const results = await Promise.all(
    items.map(async (item) => {
      const scope = hasSources(item)
        ? {
            device_ids: item.device_ids ?? [],
            location_ids: item.location_ids ?? [],
            template_ids: item.template_ids ?? [],
          }
        : dashboard;

      const key = JSON.stringify(scope);

      const metrics = metricsOf.get(key) ?? ctx.api.metrics(ctx.delegation, organisationId, scope);

      metricsOf.set(key, metrics);

      return complete(item, await metrics);
    }),
  );

  const problems = results.filter((result) => typeof result === 'string');

  if (problems.length > 0) {
    throw new ToolError('invalid_input', `Nothing was saved. ${problems.join(' ')}`);
  }

  return results.filter((result) => typeof result !== 'string');
}

export const dashboardScope = (d: {
  device_id?: string | null;
  location_id?: string | null;
  template_id?: string | null;
}): Scope => ({
  device_ids: d.device_id ? [d.device_id] : [],
  location_ids: d.location_id ? [d.location_id] : [],
  template_ids: d.template_id ? [d.template_id] : [],
});

type Placed = { id: string; x: number; y: number; width: number; height: number };

/** Fills rows left to right from row `top`, in the order given. */
export function packRows(widgets: Placed[], top = 0): Placed[] {
  let x = 0;

  let y = top;

  let rowHeight = 0;

  return widgets.map(({ id, width, height }) => {
    if (x + width > 12) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    const placed = { id, x, y, width, height };

    x += width;
    rowHeight = Math.max(rowHeight, height);

    return placed;
  });
}

const place = ({ id, x, y, width, height }: Placed): Placed => ({ id, x, y, width, height });

/**
 * Adds widgets in order and sets them in rows below what is there. When one is refused the rest
 * stay, and the answer names it, so the model fixes that one instead of starting again.
 */
export async function addWidgets(
  ctx: ToolContext,
  organisationId: string,
  dashboardId: string,
  widgets: WidgetInput[],
  existing: Placed[],
) {
  const failed: { title: string; why: string }[] = [];

  let saved: DashboardDetail | undefined;

  for (const widget of widgets) {
    try {
      saved = await ctx.api.createWidget(ctx.delegation, organisationId, dashboardId, widget);
    } catch (error) {
      failed.push({ title: widget.title, why: toToolError(error).message });
    }
  }
  const before = new Set(existing.map((widget) => widget.id));

  const added = (saved?.widgets ?? []).filter((w) => !before.has(w.id)).sort((a, b) => a.y - b.y);

  if (added.length > 1) {
    const top = Math.max(0, ...existing.map((w) => w.y + w.height));

    // Only looks: a layout that can't be saved must not make saved widgets look lost.
    await ctx.api
      .updateLayout(ctx.delegation, organisationId, dashboardId, [
        ...existing.map(place),
        ...packRows(added, top),
      ])
      .catch(() => undefined);
  }

  return {
    widgets: added.map((w) => ({ id: w.id, title: w.title, type: w.type })),
    not_added: failed.length > 0 ? failed : undefined,
  };
}

/** The saved widget with only the asked changes, so colours, limits and size set elsewhere survive. */
export function mergeWidget(current: DashboardDetail['widgets'][number], changes: WidgetItem): WidgetItem {
  const { sources, thresholds } = current;

  const ids = (key: 'device_id' | 'location_id' | 'template_id') => {
    const found = sources.flatMap((source) => (source[key] ? [source[key]] : []));

    return found.length > 0 ? found : undefined;
  };

  const typeChanged = changes.type !== undefined && changes.type !== current.type;

  const metricChanged = changes.metric_key !== undefined && changes.metric_key !== current.metric_key;

  const kept: WidgetItem = {
    title: metricChanged ? undefined : current.title,
    type: current.type,
    metric_key: current.metric_key,
    aggregation: typeChanged || metricChanged ? undefined : (current.aggregation ?? undefined),
    bucket_size: current.bucket_size,
    // A custom range needs its dates too: see untouched().
    time_range: current.time_range === 'custom' ? undefined : (current.time_range ?? undefined),
    split_by_device: current.split_by_device,
    thresholds: metricChanged
      ? undefined
      : thresholds.map((t) => ({ value: t.value, color: t.color, label: t.label ?? undefined })),
    min_value: metricChanged ? undefined : (current.min_value ?? undefined),
    max_value: metricChanged ? undefined : (current.max_value ?? undefined),
    decimals: current.decimals ?? undefined,
    width: typeChanged ? undefined : current.width,
    height: typeChanged ? undefined : current.height,
  };

  if (!hasSources(changes)) {
    kept.device_ids = ids('device_id');
    kept.location_ids = ids('location_id');
    kept.template_ids = ids('template_id');
  }
  const given = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));

  return { ...kept, ...given };
}

/** Settings Vera doesn't offer, carried over unchanged. */
export function untouched(
  current: DashboardDetail['widgets'][number],
  changes: WidgetItem,
): Partial<WidgetInput> {
  const kept: Partial<WidgetInput> = {
    compare_previous: current.compare_previous,
    show_unit: current.show_unit,
    show_legend: current.show_legend,
    color: current.color,
    true_label: current.true_label,
    false_label: current.false_label,
  };

  if (current.time_range === 'custom' && !changes.time_range) {
    kept.time_range = 'custom';
    kept.time_from = current.time_from?.toISOString();
    kept.time_to = current.time_to?.toISOString();
  }

  return kept;
}

export const widgetText = (w: WidgetInput) =>
  RULE_TYPES.includes(w.type)
    ? `${w.title} (${w.type})`
    : `${w.title} (${w.type}, ${w.aggregation} of ${w.metric_key})`;
