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
  EMAIL_SIGN_OFF,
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
  threshold: number | null;
  frequency: AlertFrequency;
  calculation: AlertCalculation;
};

export type AlertEmailInput = {
  kind: AlertEventKind;
  rule: AlertEmailRule;
  metric: { label: string; unit: string | null };
  /** `text` is the new value of a job detail that changed. */
  devices: { name: string; value: number | null; text: string | null }[];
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
  triggered: { ...EMAIL_COLOR.red, label: 'Alert' },
  resolved: { ...EMAIL_COLOR.green, label: 'Resolved' },
  changed: { ...EMAIL_COLOR.cyan, label: 'Changed' },
} as const;

function toneOf(input: AlertEmailInput) {
  if (input.rule.operator === 'changed') {
    return TONE.changed;
  }

  return input.kind === 'resolved' ? TONE.resolved : TONE.triggered;
}

function formatTime(date: Date, timezone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h12',
  }).format(date);
}

/** The finished period, from its start to the moment it ended. */
function periodText({ from, to }: { from: Date; to: Date }, timezone: string) {
  return `${formatTime(from, timezone)} to ${formatTime(to, timezone)}`;
}

function formatValue({ value, text }: AlertEmailInput['devices'][number], input: AlertEmailInput) {
  if (value === null) {
    return text ?? '–';
  }
  const unit = input.metric.unit ? ` ${input.metric.unit}` : '';

  return `${numberFormat.format(value)}${unit}`;
}

/** "Alert: Furnace too hot, Oven line 2 at 212.4 °C" for one device, "…, 3 devices" for several. */
export function alertSubject(input: AlertEmailInput) {
  const [first] = input.devices;

  const single = input.devices.length === 1 ? first : undefined;

  const who = single?.name ?? `${input.devices.length} devices`;

  const prefix = input.test ? '[Test] ' : '';

  if (input.kind === 'resolved') {
    return `${prefix}Back to normal: ${input.rule.name}, ${who}`;
  }
  if (input.rule.operator === 'changed') {
    return `${prefix}${input.rule.name}: ${who}${single?.text ? ` is now ${single.text}` : ''}`;
  }
  const reading = single && single.value !== null ? ` at ${formatValue(single, input)}` : '';

  return `${prefix}Alert: ${input.rule.name}, ${who}${reading}`;
}

function deviceTable(input: AlertEmailInput) {
  let valueHeader = 'Result';

  if (input.rule.calculation === 'latest') {
    valueHeader = input.kind === 'resolved' ? 'Value now' : 'Value';
  }
  const more = input.devices.length > 50 ? `And ${input.devices.length - 50} more` : undefined;

  return emailTable(
    ['Device', valueHeader],
    input.devices.slice(0, 50).map((device) => [device.name, formatValue(device, input)]),
    [false, true],
    more,
  );
}

/** What happened, large: one device's name and value, or how many devices. */
function hero(input: AlertEmailInput) {
  const tone = toneOf(input);

  const [first] = input.devices;

  const single = input.devices.length === 1 ? first : undefined;

  let several = input.kind === 'resolved' ? 'Devices back to normal' : 'Devices alerting';

  if (input.rule.operator === 'changed') {
    several = 'Devices changed';
  }
  const label = single?.name ?? several;

  const value = single ? formatValue(single, input) : String(input.devices.length);

  return `<mj-table padding="0" width="100%"><tr><td style="background:${tone.bg};color:${tone.fg};border-radius:16px;padding:18px 20px;font-family:${EMAIL_FONT};">
    <div style="font-size:14px;line-height:20px;font-weight:600;word-break:break-word;">${escapeHtml(label)}</div>
    <div style="font-size:36px;line-height:44px;font-weight:600;letter-spacing:-0.5px;">${escapeHtml(value)}</div>
  </td></tr></mj-table>`;
}

export async function renderAlertEmail(input: AlertEmailInput) {
  const tone = toneOf(input);

  const rule = describeAlertCondition(input.rule, input.metric);

  const condition = input.kind === 'resolved' ? `No longer true: ${rule}` : rule;

  const subject = alertSubject(input);

  const when = input.period
    ? periodText(input.period, input.timezone)
    : formatTime(input.checkedAt, input.timezone);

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
    <mj-preview>${escapeHtml(condition)}</mj-preview>
    ${MJML_SHARED_HEAD}
  </mj-head>
  <mj-body background-color="${EMAIL_COLOR.page}" width="600px">
    ${emailHeader(input.organisationName, logo)}
    ${emailCard(`
      ${testBanner}
      ${cardSection(`
        ${emailPill(tone.label, tone)}
        <mj-text css-class="vz-title" padding="0 0 6px" font-size="26px" line-height="34px" font-weight="700" letter-spacing="-0.3px" color="${EMAIL_COLOR.text}">${escapeHtml(input.rule.name)}</mj-text>
        <mj-text padding="0" font-size="15px" line-height="22px">${escapeHtml(condition)}</mj-text>
        <mj-text padding="2px 0 0" font-size="13px" line-height="20px" color="${EMAIL_COLOR.muted}">${escapeHtml(`${when} (${input.timezone})`)}</mj-text>
      `)}
      ${cardSection(hero(input))}
      ${input.devices.length > 1 ? cardSection(deviceTable(input)) : ''}
      ${cardSection(emailButton('View alert', input.alertUrl), '4px 32px 32px')}
    `)}
    ${emailFooter([
      `Sent to you by ${escapeHtml(input.organisationName)}. <a href="${escapeHtml(input.alertUrl)}" style="color:${EMAIL_COLOR.muted};text-decoration:underline;">Manage this alert</a>`,
    ])}
  </mj-body>
</mjml>`;

  const { html, errors } = await mjml2html(document, { validationLevel: 'soft', keepComments: false });

  if (errors.length > 0) {
    logger.warn('Alert email has MJML warnings', { warnings: errors.map((error) => error.formattedMessage) });
  }

  const text = [
    input.test ? 'This is a test. Nothing has been triggered.' : '',
    `${tone.label}: ${input.rule.name}`,
    condition,
    `${when} (${input.timezone})`,
    '',
    ...input.devices.map((device) => `${device.name}: ${formatValue(device, input)}`),
    '',
    `View alert: ${input.alertUrl}`,
    '',
    `Sent to you by ${input.organisationName}.`,
    EMAIL_SIGN_OFF,
  ]
    .filter((line, index, lines) => line !== '' || lines[index - 1] !== '')
    .join('\n')
    .trim();

  return { subject, html, text };
}
