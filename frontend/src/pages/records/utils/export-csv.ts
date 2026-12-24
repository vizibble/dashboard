import type { RecordPoint } from '@/pages/records/api/fetch-records';

export interface ExportColumn {
  key: string;
  label: string;
  on: boolean;
}

export type ShiftFilter = 'all' | 'day' | 'night';

export const TIME_KEY = 'time';

// Same rules as the backend aggregation: these are summed, other numbers averaged.
const SUM_KEYS = ['count', 'length', 'thread_break'];
const LENGTH_TO_KG = 0.015272727272727;

const pad = (n: number) => String(n).padStart(2, '0');

export const toDateString = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function buildCsv(
  rows: RecordPoint[],
  options: {
    columns: ExportColumn[];
    intervalMinutes: number;
    shift: ShiftFilter;
    from: string;
    to: string;
    shiftStartMinutes: number;
    lengthAsKg: boolean;
  }
): string | null {
  const { columns, intervalMinutes, shift, from, to } = options;
  const buckets = new Map<number, Record<string, unknown>[]>();

  for (const row of rows) {
    const time = new Date(row.recorded_at);
    // Shift the clock so a production day runs 00:00-24:00
    const shifted = new Date(
      time.getTime() - options.shiftStartMinutes * 60_000
    );
    const day = toDateString(shifted);
    if (day < from || day > to) continue;
    if (shift !== 'all' && shifted.getHours() < 12 !== (shift === 'day'))
      continue;

    time.setMinutes(
      Math.floor(time.getMinutes() / intervalMinutes) * intervalMinutes,
      0,
      0
    );
    const bucket = buckets.get(time.getTime()) ?? [];
    bucket.push(row.payload);
    buckets.set(time.getTime(), bucket);
  }

  if (buckets.size === 0) return null;

  const selected = columns.filter((c) => c.on);
  const lines = [selected.map((c) => formatCell(c.label)).join(',')];

  for (const [t, payloads] of [...buckets].sort((a, b) => a[0] - b[0])) {
    const d = new Date(t);
    const cells = selected.map(({ key }) => {
      if (key === TIME_KEY) {
        return `${toDateString(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      }
      const values = payloads.map((p) => p[key]).filter((v) => v != null);
      if (values.length === 0) return '';
      // Text values: max, as the backend does
      if (!values.every((v) => typeof v === 'number')) {
        return formatCell(values.map(String).sort().at(-1)!);
      }
      let result = (values as number[]).reduce((a, b) => a + b, 0);
      if (!SUM_KEYS.includes(key)) result /= values.length;
      if (key === 'length' && options.lengthAsKg) result *= LENGTH_TO_KG;
      return String(Math.round(result * 100) / 100);
    });
    lines.push(cells.join(','));
  }

  return lines.join('\r\n');
}

// Quotes cells and stops spreadsheets running untrusted text as a formula
function formatCell(value: string): string {
  const safe = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function downloadCsv(filename: string, csv: string) {
  // BOM so Excel reads UTF-8
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
