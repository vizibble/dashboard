import {
  chartAggregations,
  summaryAggregations,
  type ReportBlock,
  type ReportBlockSource,
} from '@vizibble/shared/reports';

import { env } from '@/lib/config/env';
import { ApiError } from '@/lib/core/http';
import { escapeHtml } from '@/lib/email/html';
import type { IdentifiedBlock as Block } from '@/lib/reports/report-data';
import { findOrganisationDashboardQuery, listWidgetsQuery } from '@/models/dashboards.models';

type ChartAggregation = (typeof chartAggregations)[number];
type SummaryAggregation = (typeof summaryAggregations)[number];
type ChartBlock = Extract<ReportBlock, { type: 'chart' }>;

const CHART_TYPES = new Set(['line', 'bar']);

/** Widgets that have no single-number or series form in an email. */
const SKIPPED_TYPES = new Set(['oee', 'losses', 'activity', 'state']);

const isChartAggregation = (value: string | null): value is ChartAggregation =>
  chartAggregations.includes(value as ChartAggregation);

const isSummaryAggregation = (value: string | null): value is SummaryAggregation =>
  summaryAggregations.includes(value as SummaryAggregation);

type DashboardScope = {
  id: string;
  deviceId: string | null;
  locationId: string | null;
  templateId: string | null;
};

/** A dashboard lives on the page of what it covers; `dashboard` picks it there. */
function dashboardUrl({ id, deviceId, locationId, templateId }: DashboardScope) {
  let path = '/dashboard';

  if (deviceId) {
    path = `/devices/${deviceId}`;
  } else if (locationId) {
    path = `/locations/${locationId}`;
  } else if (templateId) {
    path = `/templates/${templateId}`;
  }
  const url = new URL(path, env.FRONTEND_URL);

  url.searchParams.set('dashboard', id);

  return url.toString();
}

/** The emailed report is the dashboard: each widget becomes the closest email block. */
export async function dashboardBlocks(organisationId: string, dashboardId: string, message: string | null) {
  const dashboard = await findOrganisationDashboardQuery(dashboardId, organisationId);

  if (!dashboard) {
    throw new ApiError(400, 'Choose a dashboard of this organisation.');
  }
  const widgets = await listWidgetsQuery(dashboard.id, organisationId);

  const dashboardSources: ReportBlockSource[] = [
    {
      device_id: dashboard.deviceId,
      location_id: dashboard.locationId,
      template_id: dashboard.templateId,
    },
  ].filter((source) => source.device_id || source.location_id || source.template_id);

  const blocks: Block[] = message
    ? [{ id: 'message', type: 'text', html: `<p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>` }]
    : [];

  const skipped: string[] = [];

  for (const widget of widgets) {
    if (!widget.metricKey || SKIPPED_TYPES.has(widget.type)) {
      skipped.push(widget.title);
      continue;
    }
    const sources =
      widget.sources.length > 0
        ? widget.sources.map((source) => ({
            device_id: source.deviceId,
            location_id: source.locationId,
            template_id: source.templateId,
          }))
        : dashboardSources;

    const title = widget.title;

    if (widget.type === 'breakdown') {
      blocks.push({ id: widget.id, type: 'breakdown', title, sources });
      continue;
    }
    if (widget.type === 'status') {
      blocks.push({ id: widget.id, type: 'device_status', title, show_devices: true, sources });
      continue;
    }
    if (CHART_TYPES.has(widget.type)) {
      blocks.push({
        id: widget.id,
        type: 'chart',
        title,
        chart_type: widget.type as ChartBlock['chart_type'],
        metric_key: widget.metricKey,
        aggregation: isChartAggregation(widget.aggregation) ? widget.aggregation : 'avg',
        bucket_size: widget.bucketSize as ChartBlock['bucket_size'],
        split_by_device: widget.groupBy === 'device',
        color: widget.color,
        show_data_table: false,
        decimals: widget.decimals,
        sources,
      });
      continue;
    }
    const item = {
      label: title,
      metric_key: widget.metricKey,
      aggregation: isSummaryAggregation(widget.aggregation) ? widget.aggregation : 'latest',
      decimals: widget.decimals,
      compare_previous: widget.compareTo === 'previous_period',
    };

    blocks.push(
      widget.type === 'table'
        ? { id: widget.id, type: 'table', title, sources, items: [item] }
        : { id: widget.id, type: 'kpi', title: null, sources, items: [item] },
    );
  }

  if (skipped.length > 0) {
    blocks.push({
      id: 'skipped',
      type: 'text',
      html: `<p>Also on the dashboard: ${escapeHtml(skipped.join(', '))}</p>`,
    });
  }

  if (blocks.length > 0) {
    blocks.push({
      id: 'open-dashboard',
      type: 'button',
      text: 'Open dashboard',
      link_url: dashboardUrl(dashboard),
      align: 'left',
    });
  }

  return blocks;
}
