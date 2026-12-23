import {
  describeAlertCondition,
  type AlertCalculation,
  type AlertEventKind,
  type AlertFrequency,
  type AlertOperator,
} from '@vizibble/shared/alerts';
import mjml2html from 'mjml';

import { logger } from '@/lib/core/logger';
import {
  cardSection,
  EMAIL_COLOR,
  EMAIL_FONT,
  emailButton,
  emailCard,
  emailFooter,
  emailHeader,
  emailPill,
  emailTable,
  escapeHtml,
  MJML_SHARED_HEAD,
} from '@/lib/email/html';

export type AlertEmailRule = {
  name: string;
  operator: AlertOperator;
  threshold: number;
  frequency: AlertFrequency;
  calculation: AlertCalculation;
};

export type AlertEmailInput = {
  kind: AlertEventKind;
  rule: AlertEmailRule;
  metric: { label: string; unit: string | null };
  devices: { name: string; value: number | null }[];
  checkedAt: Date;
  /** The finished hour, day or week a periodic alert judged. */
  period: { from: Date; to: Date } | null;
  organisationName: string;
  organisationLogo: string | null;
  organisationEmailLogo: string | null;
  timezone: string;
  alertUrl: string;
  preview?: boolean;
  test?: boolean;
};

// Up to two decimals: next to a threshold, 200.4 must not read as 200.
const numberFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

/** One look for every alert: the app's tints and words say what happened. */
const TONE = {
  triggered: { ...EMAIL_COLOR.amber, label: 'Alert' },
  resolved: { ...EMAIL_COLOR.green, label: 'Resolved' },
} as const;

function toneOf(input: AlertEmailInput) {
  return input.kind === 'resolved' ? TONE.resolved : TONE.triggered;
}

function formatTime(date: Date, timezone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h12',
  })
    .format(date)
    .replace(',', '');
}

/** The finished period, from its start to the moment it ended. */
function periodText({ from, to }: { from: Date; to: Date }, timezone: string) {
  return `${formatTime(from, timezone)} – ${formatTime(to, timezone)}`;
}

function formatValue(value: number | null, input: AlertEmailInput) {
  if (value === null) {
    return '–';
  }
  const unit = input.metric.unit ? ` ${input.metric.unit}` : '';

  return `${numberFormat.format(value)}${unit}`;
}

/** "Oven line 2 is above 200 °C" for one device, "3 devices …" for several. */
export function alertSubject(input: AlertEmailInput) {
  const condition = describeAlertCondition(input.rule, input.metric);

  const [first] = input.devices;

  const who = input.devices.length === 1 && first ? first.name : `${input.devices.length} machines`;

  const prefix = input.test ? '[Test] ' : '';

  if (input.kind === 'resolved') {
    return `${prefix}Back to normal: ${input.rule.name} · ${who}`;
  }
  const detail = input.devices.length === 1 ? ` (${condition})` : '';

  return `${prefix}${TONE.triggered.label}: ${input.rule.name} · ${who}${detail}`;
}

function headline(input: AlertEmailInput) {
  const count = input.devices.length;

  const devices = count === 1 ? '1 machine' : `${count} machines`;

  const one = count === 1;

  return input.kind === 'resolved'
    ? `${devices} ${one ? 'is' : 'are'} back to normal`
    : `${devices} ${one ? 'meets' : 'meet'} this condition`;
}

function deviceTable(input: AlertEmailInput) {
  let valueHeader = 'Result';

  if (input.rule.calculation === 'latest') {
    valueHeader = input.kind === 'resolved' ? 'Value now' : 'Value';
  }
  const more = input.devices.length > 50 ? `And ${input.devices.length - 50} more` : undefined;

  return emailTable(
    ['Machine', valueHeader],
    input.devices.slice(0, 50).map((device) => [device.name, formatValue(device.value, input)]),
    [false, true],
    more,
  );
}

/** Label above value, like the app's detail lists. */
function detailCell(label: string, value: string) {
  return `<tr><td style="padding:14px 18px 0;font-family:${EMAIL_FONT};">
    <div style="font-size:12px;line-height:16px;color:${EMAIL_COLOR.muted};font-weight:500;">${escapeHtml(label)}</div>
    <div style="font-size:14px;line-height:22px;color:${EMAIL_COLOR.text};font-weight:600;word-break:break-word;">${escapeHtml(value)}</div>
  </td></tr>`;
}

export async function renderAlertEmail(input: AlertEmailInput) {
  const tone = toneOf(input);

  const condition = describeAlertCondition(input.rule, input.metric);

  const subject = alertSubject(input);

  const detailRows = [detailCell('Condition', condition)];

  if (input.period) {
    detailRows.push(detailCell('Period', periodText(input.period, input.timezone)));
  }
  detailRows.push(
    detailCell('Checked', `${formatTime(input.checkedAt, input.timezone)} (${input.timezone})`),
  );

  const details = `<mj-table padding="0" width="100%"><tr><td style="background:${EMAIL_COLOR.soft};border-radius:16px;padding:0 0 14px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${detailRows.join('')}</table></td></tr></mj-table>`;

  const testBanner = input.test
    ? cardSection(
        `<mj-table padding="0" width="100%"><tr><td style="background:${EMAIL_COLOR.cyan.bg};color:${EMAIL_COLOR.cyan.fg};border-radius:12px;padding:10px 16px;font-size:13px;line-height:20px;font-family:${EMAIL_FONT};">This is a test. Nothing has been triggered.</td></tr></mj-table>`,
        '0 32px 20px',
      )
    : '';

  const logo = input.preview
    ? input.organisationLogo
    : (input.organisationEmailLogo ?? input.organisationLogo);

  const document = `<mjml lang="en">
  <mj-head>
    <mj-title>${escapeHtml(subject)}</mj-title>
    <mj-preview>${escapeHtml(`${input.rule.name}: ${headline(input)}`)}</mj-preview>
    ${MJML_SHARED_HEAD}
  </mj-head>
  <mj-body background-color="${EMAIL_COLOR.page}" width="600px">
    ${emailHeader(input.organisationName, logo)}
    ${emailCard(`
      ${testBanner}
      ${cardSection(`
        ${emailPill(tone.label, tone)}
        <mj-text css-class="vz-title" padding="0 0 6px" font-size="26px" line-height="34px" font-weight="700" letter-spacing="-0.3px" color="${EMAIL_COLOR.text}">${escapeHtml(input.rule.name)}</mj-text>
        <mj-text padding="0" font-size="15px" line-height="22px" color="${EMAIL_COLOR.muted}">${escapeHtml(headline(input))}.</mj-text>
      `)}
      ${cardSection(details)}
      ${cardSection(deviceTable(input))}
      ${cardSection(emailButton('View alert', input.alertUrl), '4px 32px 32px')}
    `)}
    ${emailFooter([
      `You're receiving this because you're a recipient of this alert in ${escapeHtml(input.organisationName)}. <a href="${escapeHtml(input.alertUrl)}" style="color:${EMAIL_COLOR.muted};text-decoration:underline;">Manage this alert</a>`,
    ])}
  </mj-body>
</mjml>`;

  const { html, errors } = await mjml2html(document, { validationLevel: 'soft', keepComments: false });

  if (errors.length > 0) {
    logger.warn('Alert email has MJML warnings', { warnings: errors.map((error) => error.formattedMessage) });
  }

  const periodLine = input.period ? [`Period: ${periodText(input.period, input.timezone)}`] : [];

  const text = [
    input.test ? 'This is a test. Nothing has been triggered.' : '',
    `${tone.label}: ${input.rule.name}`,
    `${headline(input)}.`,
    '',
    `Condition: ${condition}`,
    ...periodLine,
    `Checked: ${formatTime(input.checkedAt, input.timezone)} (${input.timezone})`,
    '',
    ...input.devices.map((device) => `${device.name}: ${formatValue(device.value, input)}`),
    '',
    `View alert: ${input.alertUrl}`,
    '',
    `You're receiving this because you're a recipient of this alert in ${input.organisationName}.`,
    "Sent by Vizibble. This is an automated message, please don't reply.",
  ]
    .filter((line, index, lines) => line !== '' || lines[index - 1] !== '')
    .join('\n')
    .trim();

  return { subject, html, text };
}
