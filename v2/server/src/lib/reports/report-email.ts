import type { AnalyticsResult } from '@vizibble/shared/analytics';
import type { ReportBlock, ReportMetricItem } from '@vizibble/shared/reports';
import mjml2html from 'mjml';
import sanitizeHtml from 'sanitize-html';

import { escapeHtml } from '@/lib/email/html';
import { formatNumber } from '@/lib/reports/report-charts';
import type { DeviceStatusData, ReportData } from '@/lib/reports/report-data';

type IdentifiedBlock = ReportBlock & { id: string };

type ReportBranding = {
  /** Heading inside the email, variables already resolved. */
  title: string;
  /** Inbox preview line, variables already resolved. */
  previewText: string | null;
  brandColor: string;
  footerText: string | null;
};

type ReportEmailInput = {
  branding: ReportBranding;
  organisationName: string;
  periodLabel: string;
  timezone: string;
  blocks: IdentifiedBlock[];
  data: ReportData;
  /** Image src per chart block: `cid:` references when sending, data URIs in previews. */
  chartSources: Map<string, string>;
  manageUrl: string;
  /** Previews tag each block's sections so a click in the preview can select the block. */
  markBlocks?: boolean;
};

// Light-mode tokens as hex: email clients can't read CSS variables or oklch.
const color = {
  text: '#161a1f',
  body: '#3b424a',
  muted: '#626a73',
  border: '#e2e6ea',
  surface: '#f3f5f7',
  card: '#ffffff',
  up: '#1e7a3c',
  down: '#b42318',
  online: '#1e7a3c',
  offline: '#b42318',
  never: '#626a73',
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const CONTENT_WIDTH = 552;

const escape = escapeHtml;

// Rich text keeps only tags every client renders, with inline styles because Gmail and
// Outlook ignore most stylesheet rules.
function safeRichText(html: string, brandColor: string): string {
  const style = (tag: string, css: string) => (_: string, attribs: sanitizeHtml.Attributes) => ({
    tagName: tag,
    attribs: { ...attribs, style: css },
  });

  return sanitizeHtml(html, {
    allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'a', 'ul', 'ol', 'li', 'blockquote'],
    allowedAttributes: { a: ['href'] },
    allowedSchemes: ['https', 'http', 'mailto'],
    transformTags: {
      p: style('p', `margin:0 0 12px;font-size:15px;line-height:24px;color:${color.body};`),
      a: style('a', `color:${brandColor};text-decoration:underline;`),
      ul: style('ul', 'margin:0 0 12px;padding-left:22px;'),
      ol: style('ol', 'margin:0 0 12px;padding-left:22px;'),
      li: style('li', `margin:0 0 4px;font-size:15px;line-height:24px;color:${color.body};`),
      blockquote: style(
        'blockquote',
        `margin:0 0 12px;padding:4px 0 4px 14px;border-left:3px solid ${color.border};color:${color.muted};`,
      ),
    },
  });
}

function richTextToPlain(html: string): string {
  return sanitizeHtml(html.replace(/<\/(p|li|blockquote)>/g, '\n').replace(/<br\s*\/?>/g, '\n'), {
    allowedTags: [],
    allowedAttributes: {},
  })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function unitOf(result: AnalyticsResult | undefined) {
  return result?.metric?.symbol ?? result?.metric?.unit ?? '';
}

function formatValue(
  value: unknown,
  result: AnalyticsResult | undefined,
  decimals: number | null,
  /** Counts are a number of readings, not a measurement, so they carry no unit. */
  withUnit = true,
) {
  if (value === null || value === undefined) {
    return '–';
  }
  if (typeof value === 'boolean') {
    return value ? 'On' : 'Off';
  }
  if (typeof value !== 'number') {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  const unit = withUnit ? unitOf(result) : '';

  return `${formatNumber(value, decimals)}${unit ? ` ${unit}` : ''}`;
}

function metricLabel(item: ReportMetricItem, result: AnalyticsResult | undefined) {
  if (item.label) {
    return item.label;
  }
  const name = result?.metric?.label ?? item.metric_key;

  return item.aggregation === 'latest' ? name : `${name} (${item.aggregation})`;
}

/** "▲ 4.2% vs previous period", or null when there is nothing to compare. */
function deltaOf(current: unknown, previous: unknown) {
  if (typeof current !== 'number' || typeof previous !== 'number' || previous === 0) {
    return null;
  }
  const change = ((current - previous) / Math.abs(previous)) * 100;

  if (!Number.isFinite(change)) {
    return null;
  }
  const rounded = Math.abs(change) < 10 ? change.toFixed(1) : change.toFixed(0);

  return { up: change >= 0, text: `${change >= 0 ? '▲' : '▼'} ${rounded.replace('-', '')}%` };
}

type Rendered = { mjml: string; text: string };

function section(content: string, padding = '0 24px 20px') {
  return `<mj-section background-color="${color.card}" padding="${padding}"><mj-column>${content}</mj-column></mj-section>`;
}

function blockTitle(title: string | null | undefined) {
  if (!title) {
    return '';
  }

  return `<mj-text padding="0 0 10px" font-size="16px" line-height="22px" font-weight="700" color="${color.text}">${escape(title)}</mj-text>`;
}

function notice(message: string) {
  return `<mj-text padding="0" font-size="13px" line-height="20px" color="${color.muted}">${escape(message)}</mj-text>`;
}

function errorOf(results: AnalyticsResult[] | undefined) {
  return results?.find((result) => result.error)?.error ?? null;
}

function renderKpi(block: Extract<IdentifiedBlock, { type: 'kpi' }>, data: ReportData): Rendered {
  const results = data.results.get(block.id) ?? [];

  const width = `${Math.floor(100 / block.items.length)}%`;

  const lines: string[] = block.title ? [block.title.toUpperCase()] : [];

  const columns = block.items
    .map((item, index) => {
      const result = results[index];

      const summary = result?.values[0];

      const label = metricLabel(item, result);

      const value = result?.error
        ? 'Unavailable'
        : formatValue(summary?.value, result, item.decimals ?? null, item.aggregation !== 'count');

      const delta = item.compare_previous ? deltaOf(summary?.value, summary?.previous) : null;

      lines.push(`${label}: ${value}${delta ? ` (${delta.text} vs previous period)` : ''}`);

      const deltaHtml = delta
        ? `<div style="font-size:12px;line-height:18px;color:${delta.up ? color.up : color.down};font-weight:600;">${escape(delta.text)} <span style="color:${color.muted};font-weight:400;">vs previous</span></div>`
        : '';

      return `<mj-column width="${width}" padding="4px">
        <mj-text padding="14px 14px" container-background-color="${color.surface}" css-class="kpi-card">
          <div style="font-size:12px;line-height:16px;color:${color.muted};font-weight:600;">${escape(label)}</div>
          <div style="font-size:24px;line-height:32px;color:${color.text};font-weight:700;padding:4px 0 2px;">${escape(value)}</div>
          ${deltaHtml}
        </mj-text>
      </mj-column>`;
    })
    .join('');

  const title = block.title ? section(blockTitle(block.title), '0 24px 0') : '';

  return {
    mjml: `${title}<mj-section background-color="${color.card}" padding="0 20px 20px">${columns}</mj-section>`,
    text: lines.join('\n'),
  };
}

function seriesSummary(result: AnalyticsResult, decimals: number | null) {
  return result.series.map((series) => {
    const values = series.points
      .map((point) => point.value)
      .filter((value): value is number => typeof value === 'number');

    const name = series.device_name ?? result.metric?.label ?? 'All devices';

    if (values.length === 0) {
      return { name, min: '–', avg: '–', max: '–' };
    }
    const avg = values.reduce((sum, value) => sum + value, 0) / values.length;

    return {
      name,
      min: formatValue(Math.min(...values), result, decimals),
      avg: formatValue(avg, result, decimals),
      max: formatValue(Math.max(...values), result, decimals),
    };
  });
}

function tableHtml(headers: string[], rows: string[][], alignRight: boolean[]) {
  const cell = (value: string, index: number, header: boolean) =>
    `<td style="padding:8px 10px;border-bottom:1px solid ${color.border};font-size:${header ? 12 : 14}px;line-height:20px;color:${header ? color.muted : color.body};font-weight:${header ? 600 : 400};text-align:${alignRight[index] ? 'right' : 'left'};">${escape(value)}</td>`;

  return `<mj-table padding="0" cellpadding="0" cellspacing="0" width="100%" font-family="${FONT}">
    <tr style="background:${color.surface};">${headers.map((header, index) => cell(header, index, true)).join('')}</tr>
    ${rows.map((row) => `<tr>${row.map((value, index) => cell(value, index, false)).join('')}</tr>`).join('')}
  </mj-table>`;
}

function renderChart(
  block: Extract<IdentifiedBlock, { type: 'chart' }>,
  data: ReportData,
  src: string | undefined,
): Rendered {
  const result = data.results.get(block.id)?.[0];

  const title = block.title || result?.metric?.label || block.metric_key;

  const error = errorOf(data.results.get(block.id));

  if (error || !result) {
    return {
      mjml: section(blockTitle(title) + notice(`Couldn't load this data: ${error ?? 'no result'}`)),
      text: `${title}: unavailable`,
    };
  }
  const summary = seriesSummary(result, block.decimals ?? null);

  const text = summary.map((row) => `${row.name}: avg ${row.avg}, min ${row.min}, max ${row.max}`);

  if (!src) {
    return {
      mjml: section(blockTitle(title) + notice('No data for this period.')),
      text: `${title}: no data for this period`,
    };
  }

  // Alt text carries the numbers, so the chart still says something when images are blocked.
  const alt = `${title}. ${text.join('; ')}`.slice(0, 500);

  const legend =
    result.series.length > 1
      ? ''
      : `<mj-text padding="6px 0 0" font-size="12px" line-height="18px" color="${color.muted}">${escape(text[0] ?? '')}</mj-text>`;

  const table = block.show_data_table
    ? `<mj-spacer height="10px" />${tableHtml(
        ['Device', 'Lowest', 'Average', 'Highest'],
        summary.map((row) => [row.name, row.min, row.avg, row.max]),
        [false, true, true, true],
      )}`
    : '';

  return {
    mjml: section(
      `${blockTitle(title)}<mj-image padding="0" src="${escape(src)}" alt="${escape(alt)}" width="${CONTENT_WIDTH}px" fluid-on-mobile="true" border-radius="6px" />${legend}${table}`,
    ),
    text: [title, ...text].join('\n'),
  };
}

function renderTable(block: Extract<IdentifiedBlock, { type: 'table' }>, data: ReportData): Rendered {
  const results = data.results.get(block.id) ?? [];

  const error = errorOf(results);

  if (error) {
    return { mjml: section(blockTitle(block.title) + notice(`Couldn't load this data: ${error}`)), text: '' };
  }
  const devices = new Map<string, string>();

  for (const result of results) {
    for (const value of result.values) {
      if (value.device_id) {
        devices.set(value.device_id, value.device_name ?? 'Device');
      }
    }
  }
  if (devices.size === 0) {
    return { mjml: section(blockTitle(block.title) + notice('No data for this period.')), text: '' };
  }
  const headers = ['Device', ...block.items.map((item, index) => metricLabel(item, results[index]))];

  const rows = [...devices.entries()]
    .sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }))
    .map(([id, name]) => [
      name,
      ...block.items.map((item, index) => {
        const result = results[index];

        return formatValue(
          result?.values.find((value) => value.device_id === id)?.value,
          result,
          item.decimals ?? null,
          item.aggregation !== 'count',
        );
      }),
    ]);

  return {
    mjml: section(
      blockTitle(block.title) +
        tableHtml(
          headers,
          rows,
          headers.map((_, index) => index > 0),
        ),
    ),
    text: [block.title ?? '', headers.join(' | '), ...rows.map((row) => row.join(' | '))]
      .filter(Boolean)
      .join('\n'),
  };
}

const STATUS_LABEL = { online: 'Online', offline: 'Offline', never: 'Never connected' } as const;

/** A shape as well as a colour, so status never relies on colour alone. */
const STATUS_MARK = { online: '● ', offline: '▲ ', never: '' } as const;

function renderDeviceStatus(
  block: Extract<IdentifiedBlock, { type: 'device_status' }>,
  status: DeviceStatusData | undefined,
  timezone: string,
): Rendered {
  const title = block.title || 'Device status';

  if (!status || status.error) {
    return {
      mjml: section(blockTitle(title) + notice(status?.error ?? "Device status isn't available right now.")),
      text: '',
    };
  }
  const counts = { online: 0, offline: 0, never: 0 };

  for (const device of status.devices) {
    counts[device.status] += 1;
  }

  const stat = (key: keyof typeof counts) =>
    `<td width="33%" style="padding:12px 14px;background:${color.surface};border-radius:6px;">
      <div style="font-size:12px;line-height:16px;color:${color.muted};font-weight:600;">${STATUS_LABEL[key]}</div>
      <div style="font-size:24px;line-height:32px;color:${counts[key] > 0 ? color[key] : color.never};font-weight:700;">${counts[key] > 0 ? STATUS_MARK[key] : ''}${counts[key]}</div>
    </td>`;

  const gap = '<td width="8" style="width:8px;font-size:0;">&nbsp;</td>';

  const summary = `<mj-table padding="0" width="100%" font-family="${FONT}"><tr>${stat('online')}${gap}${stat('offline')}${gap}${stat('never')}</tr></mj-table>`;

  const attention = status.devices.filter((device) => device.status !== 'online');

  const seen = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  const list =
    block.show_devices && attention.length > 0
      ? `<mj-spacer height="12px" />${tableHtml(
          ['Needs attention', 'Status', 'Last seen'],
          attention
            .slice(0, 25)
            .map((device) => [
              device.name,
              STATUS_LABEL[device.status],
              device.lastSeenAt ? seen.format(device.lastSeenAt) : '–',
            ]),
          [false, false, true],
        )}`
      : '';

  return {
    mjml: section(blockTitle(title) + summary + list),
    text: `${title}: ${counts.online} online, ${counts.offline} offline, ${counts.never} never connected`,
  };
}

function renderBlock(block: IdentifiedBlock, input: ReportEmailInput): Rendered {
  const { brandColor } = input.branding;

  switch (block.type) {
    case 'heading': {
      const size = { 1: 26, 2: 20, 3: 17 }[block.level as 1 | 2 | 3] ?? 20;

      return {
        mjml: section(
          `<mj-text padding="4px 0 0" align="${block.align}" font-size="${size}px" line-height="${size + 8}px" font-weight="700" color="${color.text}">${escape(block.text)}</mj-text>`,
          '0 24px 12px',
        ),
        text: block.text.toUpperCase(),
      };
    }
    case 'text':
      return {
        mjml: section(`<mj-text padding="0">${safeRichText(block.html, brandColor)}</mj-text>`, '0 24px 8px'),
        text: richTextToPlain(block.html),
      };
    case 'kpi':
      return renderKpi(block, input.data);
    case 'chart':
      return renderChart(block, input.data, input.chartSources.get(block.id));
    case 'table':
      return renderTable(block, input.data);
    case 'device_status':
      return renderDeviceStatus(block, input.data.deviceStatus.get(block.id), input.timezone);
    case 'button':
      return {
        mjml: section(
          `<mj-button padding="0" align="${block.align}" href="${escape(block.link_url)}" background-color="${brandColor}" color="${readableOn(brandColor)}" font-size="15px" font-weight="700" inner-padding="12px 24px" border-radius="8px">${escape(block.text)}</mj-button>`,
        ),
        text: `${block.text}: ${block.link_url}`,
      };
    case 'divider':
      return {
        mjml: section(`<mj-divider padding="0" border-width="1px" border-color="${color.border}" />`),
        text: '----',
      };
    case 'spacer':
      return { mjml: section(`<mj-spacer height="${block.height}px" />`, '0 24px'), text: '' };
  }
}

/** Dark or white text, whichever reads better on the brand colour. */
function readableOn(hex: string) {
  const channel = (index: number) => parseInt(hex.slice(index, index + 2), 16) / 255;

  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);

  return luminance > 0.55 ? '#111418' : '#ffffff';
}

function header(input: ReportEmailInput) {
  const { branding } = input;

  // Uppercased here as well as in CSS: some Outlook versions ignore text-transform.
  const organisation = input.organisationName.toLocaleUpperCase('en-GB');

  return `<mj-section background-color="${branding.brandColor}" padding="4px 0 0" border-radius="10px 10px 0 0"><mj-column></mj-column></mj-section>
  <mj-section background-color="${color.card}" padding="28px 24px 20px">
    <mj-column>
      <mj-text padding="0 0 4px" font-size="12px" line-height="16px" font-weight="600" letter-spacing="0.4px" color="${color.muted}" text-transform="uppercase">${escape(organisation)}</mj-text>
      <mj-text padding="0 0 6px" font-size="24px" line-height="32px" font-weight="700" color="${color.text}">${escape(branding.title)}</mj-text>
      <mj-text padding="0" font-size="14px" line-height="20px" color="${color.muted}">${escape(input.periodLabel)} · ${escape(input.timezone)}</mj-text>
    </mj-column>
  </mj-section>
  <mj-section background-color="${color.card}" padding="0 24px 20px"><mj-column><mj-divider padding="0" border-width="1px" border-color="${color.border}" /></mj-column></mj-section>`;
}

function footer(input: ReportEmailInput) {
  const custom = input.branding.footerText
    ? `<mj-text align="center" padding="0 0 8px" font-size="12px" line-height="18px" color="${color.muted}">${escape(input.branding.footerText)}</mj-text>`
    : '';

  return `<mj-section background-color="${color.card}" padding="4px 24px 24px" border-radius="0 0 10px 10px"><mj-column></mj-column></mj-section>
  <mj-section padding="20px 16px 0">
    <mj-column>
      ${custom}
      <mj-text align="center" padding="0" font-size="12px" line-height="18px" color="${color.muted}">
        You're receiving this because ${escape(input.organisationName)} shared this report with you.
        <a href="${escape(input.manageUrl)}" style="color:${color.muted};text-decoration:underline;">Manage this report</a>
      </mj-text>
    </mj-column>
  </mj-section>`;
}

export async function renderReportEmail(input: ReportEmailInput): Promise<{ html: string; text: string }> {
  const rendered = input.blocks.map((block, index) => {
    const { mjml, text } = renderBlock(block, input);

    if (!input.markBlocks) {
      return { mjml, text };
    }

    return {
      mjml: mjml.replaceAll('<mj-section ', `<mj-section css-class="vz-block vz-block-${index}" `),
      text,
    };
  });

  const empty = rendered.length === 0 ? section(notice('This report has no content yet.')) : '';

  const document = `<mjml lang="en">
  <mj-head>
    <mj-title>${escape(input.branding.title)}</mj-title>
    <mj-preview>${escape(input.branding.previewText || `${input.branding.title}: ${input.periodLabel}`)}</mj-preview>
    <mj-attributes>
      <mj-all font-family="${FONT}" />
      <mj-text color="${color.body}" font-size="15px" line-height="24px" />
    </mj-attributes>
    <mj-style>
      .kpi-card td { border-radius: 8px; }
      @media only screen and (max-width: 480px) { .kpi-card { padding-bottom: 8px !important; } }
    </mj-style>
  </mj-head>
  <mj-body background-color="${color.surface}" width="600px">
    <mj-wrapper padding="24px 0">
      ${header(input)}
      ${rendered.map((block) => block.mjml).join('\n')}
      ${empty}
      ${footer(input)}
    </mj-wrapper>
  </mj-body>
</mjml>`;

  const { html, errors } = await mjml2html(document, { validationLevel: 'soft', keepComments: false });

  if (errors.length > 0) {
    console.warn(
      '[reports] MJML warnings',
      errors.map((error) => error.formattedMessage),
    );
  }

  const text = [
    input.branding.title,
    `${input.periodLabel} (${input.timezone})`,
    '',
    ...rendered.map((block) => block.text).filter(Boolean),
    '',
    input.branding.footerText ?? '',
    `Manage this report: ${input.manageUrl}`,
  ]
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n');

  return { html, text };
}
