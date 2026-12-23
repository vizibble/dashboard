import { z } from 'zod';

/** True when the runtime knows this IANA zone (e.g. "Europe/London", "Asia/Kolkata"). */
export function isValidTimezone(value: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });

    return true;
  } catch {
    return false;
  }
}

export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidTimezone, { message: 'Unknown timezone' });

/** A local wall-clock time, "HH:MM" (24-hour). */
export const clockTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Use a 24-hour time like 06:00' });

export const MAX_SHIFTS = 6;
const MINUTES_PER_DAY = 24 * 60;

function minutesOf(clock: string) {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);

  return hours * 60 + minutes;
}

/** A shift as [start, end) minute ranges within one day; a shift over midnight becomes two. */
function shiftSpans(shift: { start: string; end: string }): [number, number][] {
  const start = minutesOf(shift.start);

  const end = minutesOf(shift.end);

  return end > start
    ? [[start, end]]
    : [
        [start, MINUTES_PER_DAY],
        [0, end],
      ];
}

/** Hours a shift lasts, including shifts that cross midnight. */
export function shiftHours(shift: { start: string; end: string }) {
  return shiftSpans(shift).reduce((sum, [from, to]) => sum + (to - from), 0) / 60;
}

export const shiftSchema = z
  .object({
    name: z.string().trim().min(1, 'Name the shift').max(40),
    start: clockTimeSchema,
    end: clockTimeSchema,
  })
  .strict()
  .refine((shift) => shift.start !== shift.end, {
    message: 'A shift must end at a different time than it starts',
    path: ['end'],
  });

export type Shift = z.infer<typeof shiftSchema>;

/** Names are unique and shifts never overlap, including across midnight. */
export const shiftsSchema = z
  .array(shiftSchema)
  .max(MAX_SHIFTS, `At most ${MAX_SHIFTS} shifts`)
  .superRefine((shifts, ctx) => {
    const names = new Set<string>();

    shifts.forEach((shift, index) => {
      const key = shift.name.trim().toLowerCase();

      if (names.has(key)) {
        ctx.addIssue({ code: 'custom', message: 'Shift names must be unique', path: [index, 'name'] });
      }
      names.add(key);
    });
    for (let a = 0; a < shifts.length; a++) {
      for (let b = a + 1; b < shifts.length; b++) {
        const first = shifts[a];

        const second = shifts[b];

        if (!first || !second) {
          continue;
        }
        const overlaps = shiftSpans(first).some(([s1, e1]) =>
          shiftSpans(second).some(([s2, e2]) => s1 < e2 && s2 < e1),
        );

        if (overlaps) {
          ctx.addIssue({
            code: 'custom',
            message: `Overlaps with ${first.name || 'another shift'}`,
            path: [b, 'start'],
          });
        }
      }
    }
  });

/**
 * Every organisation setting, with its validation. To add a setting: add it here, add a
 * column (or child table) for it, and add a field to the page that edits it. The response,
 * update input and defaults below all derive from this object.
 */
export const organisationSettingsFieldsSchema = z.object({
  /** Reporting timezone: calendar days, weeks and chart times on every dashboard. */
  timezone: timezoneSchema,
  /** When the production day starts; "today", "yesterday" and "this week" follow it. */
  day_start: clockTimeSchema,
  /** Working shifts, for the "Current shift" and "Previous shift" ranges. */
  shifts: shiftsSchema,
});

export type OrganisationSettingsFields = z.infer<typeof organisationSettingsFieldsSchema>;

/** What an organisation uses before anyone changes a setting. */
export const DEFAULT_ORGANISATION_SETTINGS: OrganisationSettingsFields = {
  timezone: 'UTC',
  day_start: '00:00',
  shifts: [],
};

/** PATCH body: any subset of settings, at least one. Omitted settings are left as they are. */
export const updateOrganisationSettingsSchema = organisationSettingsFieldsSchema
  .partial()
  .strict()
  .refine((values) => Object.keys(values).length > 0, {
    message: 'Provide at least one setting to change',
  });

export type UpdateOrganisationSettingsInput = z.infer<typeof updateOrganisationSettingsSchema>;

export const organisationSettingsSchema = z.object({
  timezone: z.string(),
  day_start: z.string(),
  shifts: z.array(z.object({ name: z.string(), start: z.string(), end: z.string() })),
  logo: z.string().nullable(),
  can_edit: z.boolean(),
});

export type OrganisationSettings = z.infer<typeof organisationSettingsSchema>;
