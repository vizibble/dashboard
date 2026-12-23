import type { AnalyticsResult } from '@/app/pages/dashboards/shared/types';

type CsvCell = string | number | boolean | null | undefined;

const CSV_MIME_TYPE = 'text/csv;charset=utf-8';

const UTF8_BOM = '\uFEFF';

const FORMULA_PREFIX = /^[\s]*[=+\-@]/;

function sanitiseCell(cell: CsvCell): string {
  if (cell === null || cell === undefined) {
    return '';
  }

  const value = String(cell);

  // Prevent spreadsheet formula execution from untrusted text.
  // Keep actual numeric values unchanged.
  const safeValue = typeof cell === 'string' && FORMULA_PREFIX.test(value) ? `'${value}` : value;

  return /[",\r\n]/.test(safeValue) ? `"${safeValue.replaceAll('"', '""')}"` : safeValue;
}

function formatCsvRow(cells: CsvCell[]): string {
  return cells.map(sanitiseCell).join(',');
}

function toIsoString(date: Date | null | undefined): string {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    return '';
  }

  return date.toISOString();
}

function getValueHeader(result: AnalyticsResult): string {
  const label = result.metric?.label ?? 'Value';

  const symbol = result.metric?.symbol;

  return symbol ? `${label} (${symbol})` : label;
}

/**
 * Exports analytics data as CSV.
 *
 * Time-series results:
 * Timestamp, Device, Value
 *
 * Summary results:
 * Device, Value, Reading time, Previous period and Latitude, Longitude (when available)
 *
 * Timestamps are exported in UTC using ISO 8601.
 * Missing readings remain empty rather than being converted to zero.
 */
export function resultToCsv(result: AnalyticsResult): string {
  const valueHeader = getValueHeader(result);

  const rows: string[] = [];

  if (result.series.length > 0) {
    rows.push(formatCsvRow(['Timestamp', 'Machine', valueHeader]));

    for (const series of result.series) {
      const deviceName = series.device_name ?? 'All machines';

      for (const point of series.points) {
        rows.push(formatCsvRow([toIsoString(point.t), deviceName, point.value]));
      }
    }
  } else {
    const hasPrevious = result.values.some((item) => item.previous !== undefined);

    const header: CsvCell[] = ['Machine', valueHeader, 'Reading time'];

    if (hasPrevious) {
      header.push('Previous period');
    }

    // Map widgets carry each device's position.
    const hasPosition = result.values.some((item) => item.latitude != null || item.longitude != null);

    if (hasPosition) {
      header.push('Latitude', 'Longitude');
    }

    rows.push(formatCsvRow(header));

    for (const item of result.values) {
      const row: CsvCell[] = [item.device_name ?? 'All machines', item.value, toIsoString(item.t)];

      if (hasPrevious) {
        row.push(item.previous);
      }
      if (hasPosition) {
        row.push(item.latitude, item.longitude);
      }

      rows.push(formatCsvRow(row));
    }
  }

  return rows.join('\r\n');
}

/**
 * Triggers a browser CSV download.
 * Uses a UTF-8 BOM for better Excel compatibility.
 */
export function downloadCsv(filename: string, csv: string): void {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return;
  }

  const blob = new Blob([UTF8_BOM, csv], {
    type: CSV_MIME_TYPE,
  });

  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');

  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.style.display = 'none';

  document.body.appendChild(link);
  link.click();
  link.remove();

  // Allow the browser to begin consuming the Blob before revoking its URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/**
 * Creates a filesystem-friendly CSV filename.
 */
export function csvFilename(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');

  const safeName = slug || 'widget';

  const date = new Date().toISOString().slice(0, 10);

  return `${safeName}-${date}.csv`;
}
