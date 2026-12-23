import { resolveReportText, type ReportPeriod } from '@vizibble/shared/reports';

import { env } from '@/lib/config/env';
import { dashboardBlocks } from '@/lib/reports/dashboard-blocks';
import { renderChartPng } from '@/lib/reports/report-charts';
import { fetchReportData } from '@/lib/reports/report-data';
import { renderReportEmail } from '@/lib/reports/report-email';
import { resolveReportWindow, type ReportWindow } from '@/lib/reports/report-period';
import { findCalendarQuery, findOrganisationBrandingQuery } from '@/models/organisation.models';

type ReportDefinition = {
  id: string | null;
  name: string;
  subject: string;
  message: string | null;
  period: ReportPeriod;
  dashboardId: string;
};

const BRAND_COLOR = '#3fafd5';

type ReportAttachment = { cid: string; filename: string; contentType: string; content: Buffer };

type RenderedReport = {
  subject: string;
  html: string;
  text: string;
  attachments: ReportAttachment[];
  manageUrl: string;
  window: ReportWindow;
  warnings: string[];
};

type RenderOptions = {
  /** Preview mode: charts as data URIs and blocks tagged for click-to-select. */
  preview?: boolean;
  now?: Date;
};

/**
 * Fetches fresh data and renders the whole email. Sent emails reference charts as CID
 * attachments, which Gmail, Outlook and Apple Mail display without loading anything
 * from the web; previews inline them instead.
 */
export async function renderReport(
  organisationId: string,
  definition: ReportDefinition,
  { preview = false, now = new Date() }: RenderOptions = {},
): Promise<RenderedReport> {
  const [calendar, organisation, blocks] = await Promise.all([
    findCalendarQuery(organisationId),
    findOrganisationBrandingQuery(organisationId),
    dashboardBlocks(organisationId, definition.dashboardId, definition.message),
  ]);

  const organisationName = organisation.name;

  const window = await resolveReportWindow(definition.period, calendar.timezone, calendar.dayStart, now);

  const data = await fetchReportData(calendar, blocks, window);

  const attachments: ReportAttachment[] = [];

  const chartSources = new Map<string, string>();

  const warnings: string[] = [];

  const imageSource = (cid: string, contentType: string, content: Buffer) => {
    if (preview) {
      return `data:${contentType};base64,${content.toString('base64')}`;
    }
    const extension = contentType === 'image/png' ? 'png' : 'jpg';

    attachments.push({ cid, filename: `${cid.split('@')[0]}.${extension}`, contentType, content });

    return `cid:${cid}`;
  };

  blocks.forEach((block, index) => {
    if (block.type !== 'chart') {
      return;
    }
    const result = data.results.get(block.id)?.[0];

    if (!result || result.error) {
      if (result?.error) {
        warnings.push(`Block ${index + 1}: ${result.error}`);
      }

      return;
    }
    const png = renderChartPng({
      type: block.chart_type,
      result,
      timezone: calendar.timezone,
      color: block.color ?? null,
      decimals: block.decimals ?? null,
    });

    if (png) {
      chartSources.set(block.id, imageSource(`chart-${index + 1}@vizibble`, 'image/png', png));
    }
  });

  for (const [blockId, results] of data.results) {
    const index = blocks.findIndex((block) => block.id === blockId);

    if (blocks[index]?.type === 'chart') {
      continue;
    }
    const error = results.find((result) => result.error)?.error;

    if (error) {
      warnings.push(`Block ${index + 1}: ${error}`);
    }
  }

  const variables = { period: window.label, report_name: definition.name, organisation: organisationName };

  const resolve = (text: string) => resolveReportText(text, variables);

  const manageUrl = new URL(
    definition.id ? `/reports/${definition.id}` : '/reports',
    env.FRONTEND_URL,
  ).toString();

  const { html, text } = await renderReportEmail({
    branding: {
      title: definition.name,
      previewText: null,
      brandColor: BRAND_COLOR,
      footerText: null,
    },
    organisationName,
    organisationLogo: organisation.logo,
    organisationEmailLogo: organisation.emailLogo,
    preview,
    periodLabel: window.label,
    timezone: calendar.timezone,
    blocks: blocks,
    data,
    chartSources,
    manageUrl,
    markBlocks: preview,
  });

  return { subject: resolve(definition.subject), html, text, attachments, manageUrl, window, warnings };
}
