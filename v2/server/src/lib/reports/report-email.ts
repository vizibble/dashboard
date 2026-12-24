import type { AnalyticsResult } from '@vizibble/shared/analytics';
import type { ReportMetricItem } from '@vizibble/shared/reports';
import mjml2html from 'mjml';
import sanitizeHtml from 'sanitize-html';

import { logger } from '@/lib/core/logger';
import {
  cardSection,
  EMAIL_COLOR,
  EMAIL_FONT,
  EMAIL_SIGN_OFF,
  emailButton,
  emailCard,
  emailFooter,
  emailHeader,
  emailPill,
  emailTable,
  escapeHtml,
  MJML_SHARED_HEAD,
  readableOn,
} from '@/lib/email/html';
import { formatNumber } from '@/lib/reports/report-charts';
import type { DeviceStatusData, IdentifiedBlock, ReportData } from '@/lib/reports/report-data';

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
  organisationLogo: string | null;
  organisationEmailLogo: string | null;
  preview?: boolean;
  periodLabel: string;
  timezone: string;
  blocks: IdentifiedBlock[];
  data: ReportData;
  /** Image src per chart block: `cid:` references when sending, data URIs in previews. */
  chartSources: Map<string, string>;
  manageUrl: string;
};

const color = {
  text: EMAIL_COLOR.text,
  body: EMAIL_COLOR.body,
  muted: EMAIL_COLOR.muted,
  border: EMAIL_COLOR.border,
  surface: EMAIL_COLOR.soft,
};

/** The card is 600px wide with 32px padding each side. */
const CONTENT_WIDTH = 536;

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

/** "▲ 4.2%", or null when there is nothing to compare. */
function deltaOf(current: unknown, previous: unknown) {
  if (typeof current !== 'number' || typeof previous !== 'number' || previous === 0) {
    return null;
  }
  const change = ((current - previous) / Math.abs(previous)) * 100;

  if (!Number.isFinite(change)) {
    return null;
  }
  const rounded = Math.abs(change) < 10 ? change.toFixed(1) : change.toFixed(0);

  return `${change >= 0 ? '▲' : '▼'} ${rounded.replace('-', '')}%`;
}

type Rendered = { mjml: string; text: string };

function section(content: string, padding?: string) {
  return cardSection(content, padding);
}

function blockTitle(title: string | null | undefined) {
  if (!title) {
    return '';
  }

  return `<mj-text padding="0 0 12px" font-size="16px" line-height="22px" font-weight="600" color="${color.text}">${escape(title)}</mj-text>`;
}

function notice(message: string) {
  return `<mj-text padding="0" font-size="13px" line-height="20px" color="${color.muted}">${escape(message)}</mj-text>`;
}

function errorOf(results: AnalyticsResult[] | undefined) {
  return results?.find((result) => result.error)?.error ?? null;
}

type KpiBlock = Extract<IdentifiedBlock, { type: 'kpi' }>;

function kpiCard(
  item: ReportMetricItem,
  result: AnalyticsResult | undefined,
  /** The report's first number card is filled with the brand colour, as on the app's dashboards. */
  fill: string | null,
) {
  const summary = result?.values[0];

  const label = metricLabel(item, result);

  const value = result?.error
    ? 'Unavailable'
    : formatValue(summary?.value, result, item.decimals ?? null, item.aggregation !== 'count');

  const delta = item.compare_previous ? deltaOf(summary?.value, summary?.previous) : null;

  const ink = fill ? readableOn(fill) : color.text;

  const quiet = fill ? ink : color.muted;

  // No green or red: more output is good, more rejects are not, and the report can't tell which it is.
  // The blank line keeps cards side by side the same height.
  const change = delta ? `${escape(delta)} vs previous` : '&nbsp;';

  return {
    mjml: `<mj-text padding="16px 18px" container-background-color="${fill ?? color.surface}" css-class="kpi-card">
      <div style="font-size:12px;line-height:16px;color:${quiet};font-weight:500;">${escape(label)}</div>
      <div style="font-size:26px;line-height:34px;color:${ink};font-weight:500;letter-spacing:-0.5px;padding:6px 0 2px;word-break:break-word;">${escape(value)}</div>
      <div style="font-size:12px;line-height:18px;color:${quiet};">${change}</div>
    </mj-text>`,
    text: `${label}: ${value}${delta ? ` (${delta} vs previous period)` : ''}`,
  };
}

/** Neighbouring numbers, two per row on every screen. An odd one out goes first, full width. */
function renderKpis(blocks: KpiBlock[], data: ReportData, highlight: string | null): Rendered {
  const cards = blocks
    .flatMap((block) =>
      block.items.map((item, index) => ({ item, result: data.results.get(block.id)?.[index] })),
    )
    .map(({ item, result }, index) => kpiCard(item, result, index === 0 ? highlight : null));

  const odd = cards.length % 2;

  const rows = cards.slice(0, odd).map((card) => [card]);

  for (let index = odd; index < cards.length; index += 2) {
    rows.push(cards.slice(index, index + 2));
  }

  const mjml = rows
    .map((row, index) => {
      const columns = row
        .map((card) => `<mj-column width="${100 / row.length}%" padding="4px">${card.mjml}</mj-column>`)
        .join('');

      // A group keeps its columns side by side on phones.
      return `<mj-section css-class="vz-kpis" padding="0 28px ${index === rows.length - 1 ? 20 : 0}px"><mj-group>${columns}</mj-group></mj-section>`;
    })
    .join('');

  return { mjml, text: cards.map((card) => card.text).join('\n') };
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

  const numbers = (row: (typeof summary)[number]) =>
    `Average ${row.avg}, lowest ${row.min}, highest ${row.max}`;

  // One line is named by the title already.
  const text = summary.map((row) => (summary.length > 1 ? `${row.name}: ${numbers(row)}` : numbers(row)));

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
    ? `<mj-spacer height="10px" />${emailTable(
        ['Device', 'Lowest', 'Average', 'Highest'],
        summary.map((row) => [row.name, row.min, row.avg, row.max]),
        [false, true, true, true],
      )}`
    : '';

  return {
    mjml: section(
      `${blockTitle(title)}<mj-image padding="0" src="${escape(src)}" alt="${escape(alt)}" width="${CONTENT_WIDTH}px" fluid-on-mobile="true" border-radius="12px" />${legend}${table}`,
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
        emailTable(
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

  const tint = {
    online: EMAIL_COLOR.green,
    offline: EMAIL_COLOR.red,
    never: { bg: color.surface, fg: color.muted },
  };

  const stat = (key: keyof typeof counts) => {
    const tone = counts[key] > 0 ? tint[key] : { bg: color.surface, fg: color.muted };

    return `<td style="padding:14px 16px;background:${tone.bg};border-radius:14px;">
      <div style="font-size:12px;line-height:16px;color:${tone.fg};font-weight:500;">${STATUS_LABEL[key]}</div>
      <div style="font-size:26px;line-height:34px;color:${tone.fg};font-weight:600;">${counts[key] > 0 ? STATUS_MARK[key] : ''}${counts[key]}</div>
    </td>`;
  };

  const gap =
    '<td width="8" style="width:8px;padding:0;font-size:0;"><div style="width:8px;">&nbsp;</div></td>';

  const stats = [stat('online'), stat('offline')];

  if (counts.never > 0) {
    stats.push(stat('never'));
  }

  const summary = `<mj-table padding="0" width="100%" font-family="${EMAIL_FONT}"><tr>${stats.join(gap)}</tr></mj-table>`;

  const attention = status.devices.filter((device) => device.status !== 'online');

  const seen = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h12',
  });

  const list =
    block.show_devices && attention.length > 0
      ? `<mj-spacer height="12px" />${emailTable(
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
    text: `${title}: ${counts.online} online, ${counts.offline} offline${counts.never > 0 ? `, ${counts.never} never connected` : ''}`,
  };
}

/** One small table per job detail: who or what made how much. */
function renderBreakdown(block: Extract<IdentifiedBlock, { type: 'breakdown' }>, data: ReportData): Rendered {
  const breakdown = data.breakdowns.get(block.id);

  if (!breakdown || breakdown.error || breakdown.groups.length === 0) {
    const message = breakdown?.error
      ? `Couldn't load this data: ${breakdown.error}`
      : 'No running time with job details in this period.';

    return { mjml: section(blockTitle(block.title) + notice(message)), text: '' };
  }
  const number = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 1 });

  const tables = breakdown.groups.map((group) => {
    const counted = group.rows.some((row) => row.produced !== null);

    const scrapped = group.rows.some((row) => row.rejected > 0);

    const headers = [group.label];

    if (counted) {
      headers.push('Made');
    }
    if (scrapped) {
      headers.push('Rejected');
    }
    headers.push('Hours');

    const rows = group.rows.slice(0, 20).map((row) => {
      const cells = [row.value];

      if (counted) {
        cells.push(number(Math.round(row.produced ?? 0)));
      }
      if (scrapped) {
        cells.push(number(row.rejected));
      }
      cells.push(number(row.running / 3600));

      return cells;
    });

    return { headers, rows };
  });

  return {
    mjml: section(
      blockTitle(block.title) +
        tables
          .map(({ headers, rows }) =>
            emailTable(
              headers,
              rows,
              headers.map((_, index) => index > 0),
            ),
          )
          .join('<mj-spacer height="12px" />'),
    ),
    text: [
      block.title,
      ...tables.flatMap(({ headers, rows }) => [headers, ...rows].map((row) => row.join(' | '))),
    ].join('\n'),
  };
}

function renderBlock(block: Exclude<IdentifiedBlock, KpiBlock>, input: ReportEmailInput): Rendered {
  const { brandColor } = input.branding;

  switch (block.type) {
    case 'heading': {
      const size = { 1: 26, 2: 20, 3: 17 }[block.level as 1 | 2 | 3] ?? 20;

      return {
        mjml: section(
          `<mj-text padding="4px 0 0" align="${block.align}" font-size="${size}px" line-height="${size + 8}px" font-weight="600" letter-spacing="-0.2px" color="${color.text}">${escape(block.text)}</mj-text>`,
          '0 32px 12px',
        ),
        text: block.text.toUpperCase(),
      };
    }
    case 'text':
      return {
        mjml: section(`<mj-text padding="0">${safeRichText(block.html, brandColor)}</mj-text>`, '0 32px 8px'),
        text: richTextToPlain(block.html),
      };
    case 'image': {
      const source = input.preview ? block.image_url : block.email_url;

      const width = Math.round((CONTENT_WIDTH * block.width) / 100);

      return {
        mjml: section(
          `<mj-image padding="0" src="${escape(source)}" alt="${escape(block.alt)}" width="${width}px" align="${block.align}" fluid-on-mobile="true" border-radius="12px" />`,
        ),
        text: `Image: ${block.alt}`,
      };
    }
    case 'chart':
      return renderChart(block, input.data, input.chartSources.get(block.id));
    case 'table':
      return renderTable(block, input.data);
    case 'breakdown':
      return renderBreakdown(block, input.data);
    case 'device_status':
      return renderDeviceStatus(block, input.data.deviceStatus.get(block.id), input.timezone);
    case 'button':
      return {
        mjml: section(emailButton(block.text, block.link_url, block.align, brandColor)),
        text: `${block.text}: ${block.link_url}`,
      };
    case 'divider':
      return {
        mjml: section(`<mj-divider padding="0" border-width="1px" border-color="${color.border}" />`),
        text: '----',
      };
    case 'spacer':
      return { mjml: section(`<mj-spacer height="${block.height}px" />`, '0 32px'), text: '' };
  }
}

function logoOf(input: ReportEmailInput) {
  return input.preview ? input.organisationLogo : (input.organisationEmailLogo ?? input.organisationLogo);
}

function header(input: ReportEmailInput) {
  const { branding } = input;

  return section(
    `${emailPill(input.periodLabel, EMAIL_COLOR.cyan)}
    <mj-text css-class="vz-title" padding="0 0 6px" font-size="26px" line-height="34px" font-weight="700" letter-spacing="-0.3px" color="${color.text}">${escape(branding.title)}</mj-text>
    <mj-text padding="0" font-size="13px" line-height="20px" color="${color.muted}">Times in ${escape(input.timezone)}</mj-text>`,
    '0 32px 20px',
  );
}

function footer(input: ReportEmailInput) {
  const custom = input.branding.footerText ? [escape(input.branding.footerText)] : [];

  return emailFooter([
    ...custom,
    `Sent to you by ${escape(input.organisationName)}. <a href="${escape(input.manageUrl)}" style="color:${color.muted};text-decoration:underline;">Manage this report</a>`,
  ]);
}

export async function renderReportEmail(input: ReportEmailInput): Promise<{ html: string; text: string }> {
  const rendered: Rendered[] = [];

  // Each number on a dashboard is its own block; neighbours share rows.
  let numbers: KpiBlock[] = [];

  let highlight: string | null = input.branding.brandColor;

  const flushNumbers = () => {
    if (numbers.length > 0) {
      rendered.push(renderKpis(numbers, input.data, highlight));
      numbers = [];
      highlight = null;
    }
  };

  for (const block of input.blocks) {
    if (block.type === 'kpi') {
      numbers.push(block);
      continue;
    }
    flushNumbers();
    rendered.push(renderBlock(block, input));
  }
  flushNumbers();

  const empty = rendered.length === 0 ? section(notice('This report has no content yet.')) : '';

  const document = `<mjml lang="en">
  <mj-head>
    <mj-title>${escape(input.branding.title)}</mj-title>
    <mj-preview>${escape(input.branding.previewText || `${input.branding.title}: ${input.periodLabel}`)}</mj-preview>
    ${MJML_SHARED_HEAD}
    <mj-style>
      td.kpi-card { border-radius: 16px; }
      @media only screen and (max-width: 480px) { .vz-kpis > table > tbody > tr > td { padding-left: 16px !important; padding-right: 16px !important; } }
    </mj-style>
  </mj-head>
  <mj-body background-color="${EMAIL_COLOR.page}" width="600px">
    ${emailHeader(input.organisationName, logoOf(input))}
    ${emailCard(`
      ${header(input)}
      ${rendered.map((block) => block.mjml).join('\n')}
      ${empty}
    `)}
    ${footer(input)}
  </mj-body>
</mjml>`;

  const { html, errors } = await mjml2html(document, { validationLevel: 'soft', keepComments: false });

  if (errors.length > 0) {
    logger.warn('Report email has MJML warnings', {
      warnings: errors.map((error) => error.formattedMessage),
    });
  }

  const text = [
    input.branding.title,
    `${input.periodLabel} (${input.timezone})`,
    '',
    ...rendered.map((block) => block.text).filter(Boolean),
    '',
    input.branding.footerText ?? '',
    `Sent to you by ${input.organisationName}.`,
    `Manage this report: ${input.manageUrl}`,
    EMAIL_SIGN_OFF,
  ]
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n');

  return { html, text };
}
