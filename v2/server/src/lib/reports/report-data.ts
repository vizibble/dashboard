import {
  sourcesScope,
  type AnalyticsResult,
  type connectivityStatuses,
  type ParsedAnalyticsQuery,
} from '@vizibble/shared/analytics';
import type { ReportBlock, ReportBlockSource } from '@vizibble/shared/reports';

import { deviceActivity } from '@/lib/activity/device-activity';
import { OFFLINE_AFTER_SECONDS, resolveScope, runAnalyticsBatch } from '@/lib/analytics/analytics-engine';
import type { Calendar } from '@/lib/analytics/time-range';
import { ApiError } from '@/lib/core/http';
import type { ReportWindow } from '@/lib/reports/report-period';

type ConnectivityStatus = (typeof connectivityStatuses)[number];

export type DeviceStatusData = {
  error: string | null;
  devices: { name: string; status: ConnectivityStatus; lastSeenAt: Date | null }[];
};

/** Fetched data per block id: analytics results in item order, or the device list. */
export type ReportData = {
  results: Map<string, AnalyticsResult[]>;
  deviceStatus: Map<string, DeviceStatusData>;
  breakdowns: Map<string, BreakdownData>;
};

/** A dashboard's "By operator / item" widget; only dashboard emails have it, not the report contract. */
type BreakdownBlock = { id: string; type: 'breakdown'; title: string; sources: ReportBlockSource[] };

export type IdentifiedBlock = (ReportBlock & { id: string }) | BreakdownBlock;

type BreakdownData = {
  error: string | null;
  groups: {
    label: string;
    rows: { value: string; running: number; produced: number | null; rejected: number }[];
  }[];
};

async function breakdownFor(
  calendar: Calendar,
  block: BreakdownBlock,
  window: ReportWindow,
): Promise<BreakdownData> {
  try {
    const { devices } = await resolveScope(calendar.organisationId, scopeLists(block.sources));

    const keys = new Map<
      string,
      { label: string; rows: Map<string, BreakdownData['groups'][0]['rows'][0]> }
    >();

    // One machine at a time: a report can cover many, each a month of minutes.
    for (const device of devices) {
      const activity = await deviceActivity(calendar.organisationId, device.id, window, calendar.timezone);

      for (const { key, label, value, running, produced, rejected } of activity.has_rule
        ? activity.by_context
        : []) {
        const group = keys.get(key) ?? { label, rows: new Map() };

        const row = group.rows.get(value) ?? { value, running: 0, produced: null, rejected: 0 };

        row.running += running;
        row.rejected += rejected;
        if (produced !== null) {
          row.produced = (row.produced ?? 0) + produced;
        }
        group.rows.set(value, row);
        keys.set(key, group);
      }
    }

    // Item and operator first, like the widget.
    const rank = (key: string) => (key === 'item' ? 0 : key === 'operator' ? 1 : 2);

    return {
      error: null,
      groups: [...keys]
        .sort(([a], [b]) => rank(a) - rank(b))
        .map(([, group]) => ({
          label: group.label,
          rows: [...group.rows.values()].sort(
            (a, b) => (b.produced ?? 0) - (a.produced ?? 0) || b.running - a.running,
          ),
        })),
    };
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "This table isn't available right now.",
      groups: [],
    };
  }
}

function blockQueries(block: IdentifiedBlock, window: ReportWindow): ParsedAnalyticsQuery[] {
  const base = {
    time_range: 'custom' as const,
    time_from: window.from.toISOString(),
    time_to: window.to.toISOString(),
    bucket_size: 'auto' as const,
    latitude_metric: null,
    longitude_metric: null,
  };

  switch (block.type) {
    case 'kpi':
    case 'table':
      return block.items.map((item, index) => ({
        ...base,
        id: `${block.id}:${index}`,
        scope: scopeLists(block.sources),
        metric_key: item.metric_key,
        aggregation: item.aggregation,
        mode: 'summary',
        split_by_device: block.type === 'table',
        compare_previous: block.type === 'kpi' && item.aggregation !== 'latest' && item.compare_previous,
      }));
    case 'chart':
      return [
        {
          ...base,
          id: `${block.id}:0`,
          scope: scopeLists(block.sources),
          metric_key: block.metric_key,
          aggregation: block.aggregation,
          mode: 'series',
          bucket_size: block.bucket_size,
          split_by_device: block.split_by_device,
          compare_previous: false,
        },
      ];
    default:
      return [];
  }
}

/** `sourcesScope` leaves the id lists optional; the engine wants them filled. */
function scopeLists(sources: ReportBlockSource[]) {
  const scope = sourcesScope(sources);

  return {
    device_ids: scope.device_ids ?? [],
    location_ids: scope.location_ids ?? [],
    template_ids: scope.template_ids ?? [],
    include_child_locations: scope.include_child_locations ?? true,
  };
}

async function deviceStatusFor(
  organisationId: string,
  block: Extract<IdentifiedBlock, { type: 'device_status' }>,
) {
  try {
    const { devices } = await resolveScope(organisationId, scopeLists(block.sources));

    const now = Date.now();

    return {
      error: null,
      devices: devices.map((device) => ({
        name: device.name,
        lastSeenAt: device.lastSeenAt,
        status: statusOf(device.lastSeenAt, now),
      })),
    };
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Machine status isn't available right now.",
      devices: [],
    };
  }
}

function statusOf(lastSeenAt: Date | null, now: number): ConnectivityStatus {
  if (!lastSeenAt) {
    return 'never';
  }

  return now - lastSeenAt.getTime() <= OFFLINE_AFTER_SECONDS * 1000 ? 'online' : 'offline';
}

/** Runs every data block's queries as one batch, so shared scopes and metrics resolve once. */
export async function fetchReportData(
  calendar: Calendar,
  blocks: IdentifiedBlock[],
  window: ReportWindow,
): Promise<ReportData> {
  const queries = blocks.flatMap((block) => blockQueries(block, window));

  const statusBlocks = blocks.filter(
    (block): block is Extract<IdentifiedBlock, { type: 'device_status' }> => block.type === 'device_status',
  );

  const breakdownBlocks = blocks.filter((block): block is BreakdownBlock => block.type === 'breakdown');

  const [results, statuses, breakdowns] = await Promise.all([
    queries.length > 0 ? runAnalyticsBatch(calendar, queries) : Promise.resolve([]),
    Promise.all(
      statusBlocks.map(
        async (block) => [block.id, await deviceStatusFor(calendar.organisationId, block)] as const,
      ),
    ),
    Promise.all(
      breakdownBlocks.map(async (block) => [block.id, await breakdownFor(calendar, block, window)] as const),
    ),
  ]);

  const byBlock = new Map<string, AnalyticsResult[]>();

  for (const result of results) {
    const blockId = result.id.slice(0, result.id.lastIndexOf(':'));

    const existing = byBlock.get(blockId);

    if (existing) {
      existing.push(result);
    } else {
      byBlock.set(blockId, [result]);
    }
  }

  return {
    results: byBlock,
    deviceStatus: new Map(statuses),
    breakdowns: new Map(breakdowns),
  };
}
