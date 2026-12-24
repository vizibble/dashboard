import { useState } from 'react';

import { ArrowDown, ArrowUp, Download } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { toast } from 'react-toastify';

import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { fetchRecords } from '@/pages/records/api/fetch-records';
import {
  buildCsv,
  downloadCsv,
  TIME_KEY,
  toDateString,
  type ExportColumn,
  type ShiftFilter,
} from '@/pages/records/utils/export-csv';

interface Props {
  deviceId: string;
  deviceName: string;
  deviceType: string;
  date: Date;
  availableDates: string[];
  keys: string[];
  shiftStartMinutes: number;
  onClose: () => void;
}

const defaultLabel = (key: string, deviceType: string) => {
  if (key === 'length' && deviceType === 'production_count') {
    return 'Production (kg)';
  }
  const text = key.replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

// Saved order and names first, then any new keys
const loadColumns = (storageKey: string, keys: string[], type: string) => {
  let saved: ExportColumn[] = [];
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  } catch {
    // ignore a corrupt saved layout
  }
  const all = [TIME_KEY, ...keys];
  return [
    ...saved.filter((c) => all.includes(c.key)),
    ...all
      .filter((key) => !saved.some((c) => c.key === key))
      .map((key) => ({ key, label: defaultLabel(key, type), on: true })),
  ];
};

export const ExportDialog = ({
  deviceId,
  deviceName,
  deviceType,
  date,
  availableDates,
  keys,
  shiftStartMinutes,
  onClose,
}: Props) => {
  const storageKey = `records-export:${deviceType}`;
  const [columns, setColumns] = useState(() =>
    loadColumns(storageKey, keys, deviceType)
  );
  const [range, setRange] = useState<DateRange | undefined>({
    from: date,
    to: date,
  });
  const [interval, setInterval] = useState(60);
  const [shift, setShift] = useState<ShiftFilter>('all');
  const [progress, setProgress] = useState<string | null>(null);

  const update = (index: number, patch: Partial<ExportColumn>) =>
    setColumns((cols) =>
      cols.map((c, i) => (i === index ? { ...c, ...patch } : c))
    );

  const move = (index: number, step: number) =>
    setColumns((cols) => {
      const next = [...cols];
      [next[index], next[index + step]] = [next[index + step]!, next[index]!];
      return next;
    });

  const handleDownload = async () => {
    if (!range?.from) return;
    const from = toDateString(range.from);
    const to = toDateString(range.to ?? range.from);
    // A production day ends the next morning, so fetch one extra date
    const after = new Date(range.to ?? range.from);
    after.setDate(after.getDate() + 1);
    const last = toDateString(after);
    const dates = availableDates.filter((d) => d >= from && d <= last);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    localStorage.setItem(storageKey, JSON.stringify(columns));

    try {
      const rows = [];
      for (let i = 0; i < dates.length; i += 4) {
        setProgress(`Loading ${i}/${dates.length} days...`);
        const results = await Promise.all(
          dates
            .slice(i, i + 4)
            .map((d) => fetchRecords(deviceId, d, timezone, 'minute'))
        );
        rows.push(...results.flatMap((r) => r.rows));
      }
      const csv = buildCsv(rows, {
        columns,
        intervalMinutes: interval,
        shift,
        from,
        to,
        shiftStartMinutes,
        lengthAsKg: deviceType === 'production_count',
      });
      if (!csv) {
        toast.info('No records in this range.');
        return;
      }
      downloadCsv(`${deviceName}_${from}_to_${to}.csv`, csv);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setProgress(null);
    }
  };

  const selectClass = 'h-8 w-full rounded-lg border bg-background px-2 text-sm';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export CSV</DialogTitle>
        </DialogHeader>

        <Calendar
          className="mx-auto"
          defaultMonth={date}
          disabled={(d) => !availableDates.includes(toDateString(d))}
          selected={range}
          mode="range"
          excludeDisabled={false}
          onSelect={setRange}
        />

        <label className="space-y-1">
          <span className="font-medium">Interval</span>
          <select
            className={selectClass}
            value={interval}
            onChange={(e) => setInterval(Number(e.target.value))}
          >
            <option value={1}>1 minute</option>
            <option value={15}>15 minutes</option>
            <option value={60}>1 hour</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-medium">Shift</span>
          <select
            className={selectClass}
            value={shift}
            onChange={(e) => setShift(e.target.value as ShiftFilter)}
          >
            <option value="all">Full day</option>
            <option value="day">Day shift</option>
            <option value="night">Night shift</option>
          </select>
        </label>

        <div className="space-y-2">
          <span className="font-medium">Columns</span>
          {columns.map((column, i) => (
            <div key={column.key} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={column.on}
                onChange={(e) => update(i, { on: e.target.checked })}
                aria-label={`Include ${column.key}`}
              />
              <Input
                value={column.label}
                onChange={(e) => update(i, { label: e.target.value })}
                aria-label={`Name of ${column.key}`}
              />
              <Button
                disabled={i === 0}
                size="icon-sm"
                variant="ghost"
                onClick={() => move(i, -1)}
                aria-label={`Move ${column.key} up`}
              >
                <ArrowUp />
              </Button>
              <Button
                disabled={i === columns.length - 1}
                size="icon-sm"
                variant="ghost"
                onClick={() => move(i, 1)}
                aria-label={`Move ${column.key} down`}
              >
                <ArrowDown />
              </Button>
            </div>
          ))}
        </div>

        <Button
          disabled={
            !range?.from || progress !== null || !columns.some((c) => c.on)
          }
          onClick={handleDownload}
        >
          <Download />
          {progress ?? 'Download'}
        </Button>
      </DialogContent>
    </Dialog>
  );
};
