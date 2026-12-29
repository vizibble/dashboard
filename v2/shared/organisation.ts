import { z } from 'zod';

/** Takes IANA names like "Asia/Kolkata". Intl throws if it doesn't know the zone. */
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

/** Local time, not UTC. */
export const clockTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Use a 24-hour time like 06:00' });

export const MAX_SHIFTS = 6;
const MINUTES_PER_DAY = 24 * 60;

function minutesOf(clock: string) {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);

  return hours * 60 + minutes;
}

/** In minutes from midnight. A night shift is split in two so overlaps are easy to check. */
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

/** Names have to be unique and shifts can't overlap, even past midnight. */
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
 * To add a setting, put it here, add a column (or child table) for it, and add a field to the
 * settings page. The update schema below picks it up on its own, but the default and the
 * response schema need it too.
 */
export const organisationSettingsFieldsSchema = z.object({
  /** Used for days, weeks and chart times on every dashboard. */
  timezone: timezoneSchema,
  /** When the production day starts. "Today", "yesterday" and "this week" all go by this. */
  day_start: clockTimeSchema,
  /** Needed for the "Current shift" and "Previous shift" ranges. */
  shifts: shiftsSchema,
});

export type OrganisationSettingsFields = z.infer<typeof organisationSettingsFieldsSchema>;

export const DEFAULT_ORGANISATION_SETTINGS: OrganisationSettingsFields = {
  timezone: 'UTC',
  day_start: '00:00',
  shifts: [],
};

/** Send only what you want to change. */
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
