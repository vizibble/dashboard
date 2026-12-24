import { shiftHours, type Shift } from '@vizibble/shared/organisation';

const MINUTES_PER_DAY = 24 * 60;

function toMinutes(clock: string) {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);

  return hours * 60 + minutes;
}

function toClock(minutes: number) {
  const wrapped = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;

  return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}

type ShiftPreset = {
  id: string;
  label: string;
  description: string;
  build: (start: string) => Shift[];
};

function evenShifts(names: string[], hours: number) {
  return (start: string): Shift[] =>
    names.map((name, index) => ({
      name,
      start: toClock(toMinutes(start) + index * hours * 60),
      end: toClock(toMinutes(start) + (index + 1) * hours * 60),
    }));
}

/** Common plant patterns, anchored on the production day start. */
export const SHIFT_PRESETS: ShiftPreset[] = [
  {
    id: 'three-8',
    label: '3 × 8 h',
    description: 'Morning, Afternoon, Night',
    build: evenShifts(['Morning', 'Afternoon', 'Night'], 8),
  },
  {
    id: 'two-12',
    label: '2 × 12 h',
    description: 'Day, Night',
    build: evenShifts(['Day', 'Night'], 12),
  },
  {
    id: 'one-day',
    label: 'One shift',
    description: 'One 9-hour day shift',
    build: evenShifts(['Day'], 9),
  },
];

/** Where presets start when the day starts at midnight: 06:00 is the most common first shift. */
export function presetAnchor(dayStart: string) {
  return dayStart === '00:00' ? '06:00' : dayStart;
}

/** A sensible next shift: starts when the last one ends, 8 h long, capped at the first shift's start. */
export function nextShift(shifts: Shift[], dayStart: string): Shift {
  const used = new Set(shifts.map((shift) => shift.name.trim().toLowerCase()));

  let number = shifts.length + 1;

  while (used.has(`shift ${number}`)) {
    number++;
  }

  const last = shifts.at(-1);

  const start = last?.end ?? presetAnchor(dayStart);

  let end = toMinutes(start) + 8 * 60;

  const first = shifts[0];

  if (first) {
    const gap = (toMinutes(first.start) - toMinutes(start) + MINUTES_PER_DAY) % MINUTES_PER_DAY;

    if (gap > 0 && gap < 8 * 60) {
      end = toMinutes(start) + gap;
    }
  }

  return { name: `Shift ${number}`, start, end: toClock(end) };
}

/** The clock time some hours after another. */
export function clockAfter(clock: string, hours: number) {
  return toClock(toMinutes(clock) + hours * 60);
}

/** Shifts as percentages of a production day. One running past the day's end continues at its start. */
export function shiftBlocks(shifts: Shift[], dayStart: string) {
  const percent = (minutes: number) => (minutes / MINUTES_PER_DAY) * 100;

  return shifts.flatMap(({ start, end }, index) => {
    if (start === end) {
      return [];
    }
    const from = (toMinutes(start) - toMinutes(dayStart) + MINUTES_PER_DAY) % MINUTES_PER_DAY;

    const to = from + shiftHours({ start, end }) * 60;

    const block = { index, start, end, left: percent(from) };

    if (to <= MINUTES_PER_DAY) {
      return [{ ...block, width: percent(to - from) }];
    }

    return [
      { ...block, width: percent(MINUTES_PER_DAY - from) },
      { ...block, left: 0, width: percent(to - MINUTES_PER_DAY) },
    ];
  });
}

/** Total hours the shifts cover (overlaps are a validation error, so a plain sum is fine). */
export function coveredHours(shifts: Shift[]) {
  return shifts.reduce((sum, shift) => (shift.start === shift.end ? sum : sum + shiftHours(shift)), 0);
}

/** Formats hours as "8 h" or "7.5 h". */
export function formatHours(hours: number) {
  return Number.isInteger(hours) ? `${hours} h` : `${hours.toFixed(1)} h`;
}
