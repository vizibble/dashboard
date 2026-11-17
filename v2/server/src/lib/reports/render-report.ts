import { resolveReportText, type ReportBlock, type ReportPeriod } from '@vizibble/shared/reports';

import { env } from '@/lib/config/env';
import { renderChartPng } from '@/lib/reports/report-charts';
import { fetchReportData } from '@/lib/reports/report-data';
import { renderReportEmail } from '@/lib/reports/report-email';
import { resolveReportWindow, type ReportWindow } from '@/lib/reports/report-period';
import { findOrganisationNameQuery } from '@/models/organisation.models';
import { findCalendarQuery } from '@/models/settings.models';

type ReportDefinition = {
  id: string | null;
  /** Internal name; the email title falls back to it. */
  name: string;
  subject: string;
  emailTitle: string | null;
  previewText: string | null;
  period: ReportPeriod;
  brandColor: string;
  footerText: string | null;
  blocks: (ReportBlock & { id: string })[];
};

type ReportAttachment = { cid: string; filename: string; contentType: string; content: Buffer };

type RenderedReport = {
  subject: string;
  html: string;
  text: string;
  attachments: ReportAttachment[];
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
  const [calendar, organisationName] = await Promise.all([
    findCalendarQuery(organisationId),
    findOrganisationNameQuery(organisationId),
  ]);

  const window = await resolveReportWindow(definition.period, calendar.timezone, calendar.dayStart, now);

  const data = await fetchReportData(calendar, definition.blocks, window);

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

  definition.blocks.forEach((block, index) => {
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
    const index = definition.blocks.findIndex((block) => block.id === blockId);

    if (definition.blocks[index]?.type === 'chart') {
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
      title: resolve(definition.emailTitle || definition.name),
      previewText: definition.previewText ? resolve(definition.previewText) : null,
      brandColor: definition.brandColor,
      footerText: definition.footerText,
    },
    organisationName,
    periodLabel: window.label,
    timezone: calendar.timezone,
    blocks: definition.blocks,
    data,
    chartSources,
    manageUrl,
    markBlocks: preview,
  });

  return { subject: resolve(definition.subject), html, text, attachments, window, warnings };
}
