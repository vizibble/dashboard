import {
  describeAlertCondition,
  type AlertCalculation,
  type AlertEventKind,
  type AlertFrequency,
  type AlertOperator,
  type AlertSeverity,
} from '@vizibble/shared/alerts';
import mjml2html from 'mjml';

import { escapeHtml } from '@/lib/email/html';

export type AlertEmailRule = {
  name: string;
  severity: AlertSeverity;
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
  timezone: string;
  alertUrl: string;
  test?: boolean;
};

// Light-mode tokens as hex: email clients can't read CSS variables or oklch.
const emailColor = {
  text: '#161a1f',
  body: '#3b424a',
  muted: '#626a73',
  border: '#e2e6ea',
  surface: '#f3f5f7',
  card: '#ffffff',
  green: '#1e7a3c',
  red: '#b42318',
  amber: '#b54708',
};

const EMAIL_FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

// Up to two decimals: next to a threshold, 200.4 must not read as 200.
const numberFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

/** One look for every alert: colour says how serious it is, words say what happened. */
const TONE = {
  critical: { accent: emailColor.red, background: '#fdecea', label: 'Critical alert' },
  warning: { accent: emailColor.amber, background: '#fef4e6', label: 'Warning' },
  resolved: { accent: emailColor.green, background: '#e8f5ec', label: 'Resolved' },
} as const;

function toneOf(input: AlertEmailInput) {
  return input.kind === 'resolved' ? TONE.resolved : TONE[input.rule.severity];
}

function formatTime(date: Date, timezone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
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

  const who = input.devices.length === 1 && first ? first.name : `${input.devices.length} devices`;

  const prefix = input.test ? '[Test] ' : '';

  if (input.kind === 'resolved') {
    return `${prefix}Back to normal: ${input.rule.name} · ${who}`;
  }
  const detail = input.devices.length === 1 ? ` (${condition})` : '';

  return `${prefix}${TONE[input.rule.severity].label}: ${input.rule.name} · ${who}${detail}`;
}

function headline(input: AlertEmailInput) {
  const count = input.devices.length;

  const devices = count === 1 ? '1 device' : `${count} devices`;

  const one = count === 1;

  return input.kind === 'resolved'
    ? `${devices} ${one ? 'is' : 'are'} back to normal`
    : `${devices} ${one ? 'meets' : 'meet'} this condition`;
}

function deviceTable(input: AlertEmailInput) {
  const cell = (value: string, header: boolean, right: boolean) =>
    `<td style="padding:9px 12px;border-bottom:1px solid ${emailColor.border};font-size:${header ? 12 : 14}px;line-height:20px;color:${header ? emailColor.muted : emailColor.body};font-weight:${header ? 600 : 400};text-align:${right ? 'right' : 'left'};">${escapeHtml(value)}</td>`;

  const rows = input.devices
    .slice(0, 50)
    .map(
      (device) =>
        `<tr>${cell(device.name, false, false)}${cell(formatValue(device.value, input), false, true)}</tr>`,
    )
    .join('');

  const more =
    input.devices.length > 50
      ? `<tr><td colspan="2" style="padding:9px 12px;font-size:13px;color:${emailColor.muted};">And ${input.devices.length - 50} more</td></tr>`
      : '';

  let valueHeader = 'Result';

  if (input.rule.calculation === 'latest') {
    valueHeader = input.kind === 'resolved' ? 'Value now' : 'Value';
  }

  return `<mj-table padding="0" cellpadding="0" cellspacing="0" width="100%" font-family="${EMAIL_FONT}">
    <tr style="background:${emailColor.surface};">${cell('Device', true, false)}${cell(valueHeader, true, true)}</tr>
    ${rows}${more}
  </mj-table>`;
}

function detailRow(label: string, value: string) {
  return `<tr>
    <td style="padding:4px 0;font-size:13px;line-height:20px;color:${emailColor.muted};width:96px;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:4px 0;font-size:13px;line-height:20px;color:${emailColor.text};">${escapeHtml(value)}</td>
  </tr>`;
}

export async function renderAlertEmail(input: AlertEmailInput) {
  const tone = toneOf(input);

  const condition = describeAlertCondition(input.rule, input.metric);

  const subject = alertSubject(input);

  const detailRows = [detailRow('Condition', condition)];

  if (input.period) {
    detailRows.push(detailRow('Period', periodText(input.period, input.timezone)));
  }
  detailRows.push(detailRow('Checked', `${formatTime(input.checkedAt, input.timezone)} (${input.timezone})`));

  const details = detailRows.join('');

  const testBanner = input.test
    ? `<mj-section background-color="${emailColor.surface}" padding="10px 24px"><mj-column><mj-text padding="0" align="center" font-size="12px" color="${emailColor.muted}">This is a test. Nothing has been triggered.</mj-text></mj-column></mj-section>`
    : '';

  const document = `<mjml lang="en">
  <mj-head>
    <mj-title>${escapeHtml(subject)}</mj-title>
    <mj-preview>${escapeHtml(`${input.rule.name}: ${headline(input)}`)}</mj-preview>
    <mj-attributes>
      <mj-all font-family="${EMAIL_FONT}" />
      <mj-text color="${emailColor.body}" font-size="15px" line-height="24px" />
    </mj-attributes>
  </mj-head>
  <mj-body background-color="${emailColor.surface}" width="600px">
    <mj-wrapper padding="24px 0">
      <mj-section background-color="${tone.accent}" padding="4px 0 0" border-radius="10px 10px 0 0"><mj-column></mj-column></mj-section>
      ${testBanner}
      <mj-section background-color="${emailColor.card}" padding="28px 24px 8px">
        <mj-column>
          <mj-text padding="0 0 10px" font-size="12px" line-height="16px" font-weight="600" letter-spacing="0.4px" color="${emailColor.muted}">${escapeHtml(input.organisationName.toLocaleUpperCase('en-GB'))}</mj-text>
          <mj-table padding="0 0 14px" width="auto"><tr><td style="background:${tone.background};color:${tone.accent};border-radius:999px;padding:4px 12px;font-size:12px;line-height:16px;font-weight:700;font-family:${EMAIL_FONT};">${escapeHtml(tone.label)}</td></tr></mj-table>
          <mj-text padding="0 0 6px" font-size="22px" line-height="30px" font-weight="700" color="${emailColor.text}">${escapeHtml(input.rule.name)}</mj-text>
          <mj-text padding="0" font-size="15px" line-height="22px" color="${emailColor.body}">${escapeHtml(headline(input))}.</mj-text>
        </mj-column>
      </mj-section>
      <mj-section background-color="${emailColor.card}" padding="16px 24px">
        <mj-column>
          <mj-table padding="0" width="100%" font-family="${EMAIL_FONT}">${details}</mj-table>
        </mj-column>
      </mj-section>
      <mj-section background-color="${emailColor.card}" padding="4px 24px 20px">
        <mj-column>${deviceTable(input)}</mj-column>
      </mj-section>
      <mj-section background-color="${emailColor.card}" padding="0 24px 28px" border-radius="0 0 10px 10px">
        <mj-column>
          <mj-button padding="0" align="left" href="${escapeHtml(input.alertUrl)}" background-color="${emailColor.text}" color="#ffffff" font-size="15px" font-weight="700" inner-padding="12px 24px" border-radius="8px">View alert</mj-button>
        </mj-column>
      </mj-section>
      <mj-section padding="20px 16px 0">
        <mj-column>
          <mj-text align="center" padding="0" font-size="12px" line-height="18px" color="${emailColor.muted}">
            You're receiving this because you're a recipient of this alert in ${escapeHtml(input.organisationName)}.
            <a href="${escapeHtml(input.alertUrl)}" style="color:${emailColor.muted};text-decoration:underline;">Manage this alert</a>
          </mj-text>
        </mj-column>
      </mj-section>
    </mj-wrapper>
  </mj-body>
</mjml>`;

  const { html, errors } = await mjml2html(document, { validationLevel: 'soft', keepComments: false });

  if (errors.length > 0) {
    console.warn(
      '[alerts] MJML warnings',
      errors.map((error) => error.formattedMessage),
    );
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
  ]
    .filter((line, index, lines) => line !== '' || lines[index - 1] !== '')
    .join('\n')
    .trim();

  return { subject, html, text };
}
