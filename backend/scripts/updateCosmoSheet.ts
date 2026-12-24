/**
 * Adds yesterday's Cosmo jobs (one product, one shift) to the client's sheet.
 * Only appends; rows whose Entry No. already exists are left untouched.
 * Dry run unless SHEET_WRITE=true.
 * Pass a date (YYYY-MM-DD) to fill a past day instead.
 */
import 'dotenv/config';
import { auth, sheets } from '@googleapis/sheets';
import pool from '../service/dbConnection.js';
import { getISTBoundaryTimestamps } from '../service/istWindow.js';

const TAB = "'Production Entry'!A:L";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const SHIFT_MS = 12 * 60 * 60 * 1000;
const PRODUCT_FIXES: Record<string, string> = {
  ALLOW22MM: 'ALLOY22MM',
  '5G': '5GM',
  '0': '',
  Unknown: '',
};

// Keyed by the device's product name. Code and process come from the client;
// unlisted products keep the device name and leave both blank.
const PRODUCTS: Record<
  string,
  { name: string; code: string; process: string }
> = {
  '10gm tablet': { name: '10 GM Tablet', code: '', process: '' },
  '5GM': { name: '5 GM', code: '', process: '' },
  '5MM': { name: '5 MM', code: '', process: '' },
  '15MM': { name: '15 MM', code: '', process: '' },
  '22MM': { name: '22 MM', code: '', process: '' },
  ALLOY22MM: { name: 'Alloy 22 MM', code: '', process: '' },
};

interface Job {
  shift: 'Day' | 'Night';
  product: string;
  first: Date;
  last: Date;
  qty: number;
  minutes: Set<number>;
}

const istTime = (date: Date) =>
  new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(11, 16);
const minuteOf = (date: Date) => Math.floor(date.getTime() / 60_000);

async function main(): Promise<void> {
  const deviceId = process.env['COSMO_DEVICE_ID'];
  const spreadsheetId = process.env['COSMO_SHEET_ID'];
  if (!deviceId || !spreadsheetId) {
    throw new Error('COSMO_DEVICE_ID and COSMO_SHEET_ID are required.');
  }

  const day = process.argv[2];
  const { startTime, endTime } = day
    ? {
        startTime: new Date(`${day}T08:30:00+05:30`),
        endTime: new Date(Date.parse(`${day}T08:30:00+05:30`) + 2 * SHIFT_MS),
      }
    : getISTBoundaryTimestamps();
  const date = new Date(startTime.getTime() + IST_OFFSET_MS)
    .toISOString()
    .slice(0, 10);

  const device = await pool.query<{ name: string }>(
    'SELECT name FROM devices WHERE device_id = $1',
    [deviceId]
  );
  const machine = device.rows[0]?.name;
  if (!machine) throw new Error(`Device ${deviceId} not found.`);

  const readings = await pool.query<{
    payload: { count?: unknown; product?: unknown };
    recorded_at: Date;
  }>(
    `SELECT payload, recorded_at FROM sensor_readings
     WHERE device_id = $1 AND recorded_at >= $2 AND recorded_at < $3
     ORDER BY recorded_at ASC`,
    [deviceId, startTime, endTime]
  );

  const jobs: Job[] = [];
  // Rejections (negative counts) seen before their job has made a piece
  const rejected = new Map<string, number>();
  for (const { payload, recorded_at } of readings.rows) {
    const count = Number(payload.count);
    if (!Number.isFinite(count) || count === 0) continue;

    const raw = String(payload.product ?? '').trim();
    const product = PRODUCT_FIXES[raw] ?? raw;
    const shift =
      recorded_at.getTime() - startTime.getTime() < SHIFT_MS ? 'Day' : 'Night';
    const key = `${shift}|${product}`;
    let job = jobs.at(-1);
    const sameJob = job?.shift === shift && job.product === product;

    if (count < 0) {
      if (sameJob) job!.qty += count;
      else rejected.set(key, (rejected.get(key) ?? 0) + count);
      continue;
    }
    if (!job || !sameJob) {
      job = {
        shift,
        product,
        first: recorded_at,
        last: recorded_at,
        qty: rejected.get(key) ?? 0,
        minutes: new Set(),
      };
      rejected.delete(key);
      jobs.push(job);
    }
    job.last = recorded_at;
    job.qty += count;
    job.minutes.add(minuteOf(recorded_at));
  }

  const credentials = process.env['GOOGLE_SERVICE_ACCOUNT_JSON'];
  const api = sheets({
    version: 'v4',
    auth: new auth.GoogleAuth({
      // Without the variable, GOOGLE_APPLICATION_CREDENTIALS (a file path) is used
      ...(credentials && { credentials: JSON.parse(credentials) }),
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    }),
  });

  const existing =
    (await api.spreadsheets.values.get({ spreadsheetId, range: TAB })).data
      .values ?? [];
  const entryNos = new Set(existing.map((row) => row[2]));
  let previousProduct: string | undefined =
    existing.length > 1 ? (existing.at(-1)?.[5] ?? '') : undefined;

  const rows: (string | number)[][] = [];
  jobs.forEach((job, index) => {
    const entryNo = `PE-${date.replaceAll('-', '')}-${String(index + 1).padStart(2, '0')}`;
    if (entryNos.has(entryNo)) return;

    const downTime =
      minuteOf(job.last) - minuteOf(job.first) + 1 - job.minutes.size;
    const info = PRODUCTS[job.product];
    // Compared with the sheet's Product Name column, so use the shown name
    const name = info?.name ?? job.product;
    const partChange =
      previousProduct !== undefined && previousProduct !== name;
    previousProduct = name;

    rows.push([
      date,
      `${istTime(job.first)}–${istTime(job.last)}`,
      entryNo,
      job.shift,
      info?.code ?? '',
      name.replace(/^[=+\-@]+/, ''), // never let device text be a formula
      machine,
      info?.process ?? '',
      job.qty,
      `${downTime} min`,
      partChange ? 'Yes' : 'No',
      '', // Production Status: client fills
    ]);
  });

  console.table(rows);
  if (process.env['SHEET_WRITE'] !== 'true') {
    console.log(`[Sheet] Dry run: ${rows.length} row(s) not written.`);
    return;
  }
  if (rows.length > 0) {
    await api.spreadsheets.values.append({
      spreadsheetId,
      range: TAB,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: rows },
    });
  }
  console.log(`[Sheet] Added ${rows.length} row(s) for ${date}.`);
}

main()
  .catch((error) => {
    console.error('[Sheet] Error:', error.message ?? error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
