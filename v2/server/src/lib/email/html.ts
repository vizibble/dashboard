/** Escapes text for HTML element content and attribute values. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** The web app's light theme as hex: email clients can't read CSS variables or oklch. */
export const EMAIL_COLOR = {
  page: '#e6ebee', // --background
  card: '#ffffff', // --card
  text: '#12161b', // --foreground
  body: '#2b3036',
  muted: '#53595f', // --muted-foreground
  soft: '#f2f6f8', // --muted
  border: '#e1e8ec', // --border
  brand: '#3fafd5', // --primary
  cyan: { bg: '#dff2f9', fg: '#176580' }, // --tint-cyan
  green: { bg: '#d9f5d6', fg: '#2f6b2a' }, // --tint-green
  amber: { bg: '#fdf0d5', fg: '#8a5a10' }, // --tint-amber
  red: { bg: '#fde4e2', fg: '#b42318' },
};

/** System fonts: the app's Inter would need a web font that Gmail and Outlook ignore. */
export const EMAIL_FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/**
 * Head parts both MJML emails share. Light only: charts and status colours are drawn for a light
 * page, and half-inverted dark mode makes them unreadable. Mobile rules tighten the card and tables.
 */
export const MJML_SHARED_HEAD = `<mj-raw>
  <meta name="color-scheme" content="light only" />
  <meta name="supported-color-schemes" content="light only" />
</mj-raw>
<mj-attributes>
  <mj-all font-family="${EMAIL_FONT}" />
  <mj-text color="${EMAIL_COLOR.body}" font-size="15px" line-height="24px" />
</mj-attributes>
<mj-style>
  :root { color-scheme: light only; supported-color-schemes: light only; }
  @media only screen and (max-width: 480px) {
    .vz-pad > table > tbody > tr > td { padding-left: 20px !important; padding-right: 20px !important; }
    .vz-table td { padding: 8px !important; font-size: 13px !important; }
    .vz-title div { font-size: 22px !important; line-height: 30px !important; }
  }
</mj-style>`;

/** A rounded tinted label, like the app's badges. */
export function emailPill(text: string, tone: { bg: string; fg: string }) {
  return `<mj-table padding="0 0 16px" width="auto"><tr><td style="background:${tone.bg};color:${tone.fg};border-radius:999px;padding:5px 12px;font-size:12px;line-height:16px;font-weight:600;font-family:${EMAIL_FONT};">${escapeHtml(text)}</td></tr></mj-table>`;
}

/** Organisation logo, or its name when it has none, above the card. */
export function emailHeader(organisationName: string, logo: string | null) {
  const content = logo
    ? `<mj-image src="${escapeHtml(logo)}" alt="${escapeHtml(organisationName)}" width="140px" align="left" padding="0" />`
    : `<mj-text padding="0" font-size="16px" line-height="24px" font-weight="700" color="${EMAIL_COLOR.text}">${escapeHtml(organisationName)}</mj-text>`;

  return `<mj-section css-class="vz-pad" padding="32px 32px 16px"><mj-column>${content}</mj-column></mj-section>`;
}

export const EMAIL_SIGN_OFF = "Powered by Vizibble. Please don't reply to this email.";

/** Quiet footer below the card. Lines are trusted HTML; escape user values before passing them in. */
export function emailFooter(lines: string[]) {
  const all = [...lines, EMAIL_SIGN_OFF];

  return `<mj-section padding="20px 24px 40px"><mj-column>${all
    .map(
      (line) =>
        `<mj-text align="center" padding="0 0 6px" font-size="12px" line-height="18px" color="${EMAIL_COLOR.muted}">${line}</mj-text>`,
    )
    .join('')}</mj-column></mj-section>`;
}

/** A data table with a rounded header row and hairline rows, as in the app. */
export function emailTable(headers: string[], rows: string[][], alignRight: boolean[], note?: string) {
  const last = headers.length - 1;

  const cell = (value: string, index: number, header: boolean) => {
    const left = index === 0 ? '10px' : '0';

    const right = index === last ? '10px' : '0';

    const radius = header ? `border-radius:${left} ${right} ${right} ${left};` : '';

    const line = header ? '' : `border-bottom:1px solid ${EMAIL_COLOR.border};`;

    return `<td style="padding:10px 12px;${line}${radius}${header ? `background:${EMAIL_COLOR.soft};` : ''}font-size:${header ? 12 : 14}px;line-height:20px;color:${header ? EMAIL_COLOR.muted : EMAIL_COLOR.body};font-weight:${header ? 600 : 400};text-align:${alignRight[index] ? 'right' : 'left'};word-break:break-word;">${escapeHtml(value)}</td>`;
  };

  const noteRow = note
    ? `<tr><td colspan="${headers.length}" style="padding:10px 12px;font-size:13px;line-height:20px;color:${EMAIL_COLOR.muted};">${escapeHtml(note)}</td></tr>`
    : '';

  return `<mj-table css-class="vz-table" padding="0" cellpadding="0" cellspacing="0" width="100%" font-family="${EMAIL_FONT}">
    <tr>${headers.map((header, index) => cell(header, index, true)).join('')}</tr>
    ${rows.map((row) => `<tr>${row.map((value, index) => cell(value, index, false)).join('')}</tr>`).join('')}
    ${noteRow}
  </mj-table>`;
}

/** Dark or white text, whichever reads better on a background colour. */
export function readableOn(hex: string) {
  const channel = (index: number) => parseInt(hex.slice(index, index + 2), 16) / 255;

  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);

  return luminance > 0.55 ? '#111418' : '#ffffff';
}

/** The app's primary button: brand fill, pill shape. */
export function emailButton(
  label: string,
  href: string,
  align = 'left',
  background: string = EMAIL_COLOR.brand,
) {
  const color = readableOn(background);

  return `<mj-button padding="0" align="${align}" href="${escapeHtml(href)}" background-color="${background}" color="${color}" font-size="15px" font-weight="600" inner-padding="13px 28px" border-radius="999px">${escapeHtml(label)}</mj-button>`;
}

/** The white card every email sits in. */
export function emailCard(content: string) {
  return `<mj-wrapper background-color="${EMAIL_COLOR.card}" border-radius="20px" padding="32px 0 8px">${content}</mj-wrapper>`;
}

/** A padded row inside the card; the class lets phones narrow the side padding. */
export function cardSection(content: string, padding = '0 32px 24px') {
  return `<mj-section css-class="vz-pad" padding="${padding}"><mj-column>${content}</mj-column></mj-section>`;
}
