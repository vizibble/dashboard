import {
  DEFAULT_ORGANISATION_SETTINGS,
  type OrganisationSettingsFields,
  type UpdateOrganisationSettingsInput,
} from '@vizibble/shared/settings';
import { asc, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { organisationSettings, organisationShift } from '@/db/schema';
import type { Calendar } from '@/lib/analytics/time-range';

/** PostgreSQL returns `time` as "HH:MM:SS"; the API uses "HH:MM". */
const toClock = (value: string) => value.slice(0, 5);

/** All settings for an organisation; defaults when none have been saved yet. */
export async function findSettingsQuery(organisationId: string): Promise<OrganisationSettingsFields> {
  const [[row], shifts] = await Promise.all([
    db
      .select({ timezone: organisationSettings.timezone, dayStart: organisationSettings.dayStart })
      .from(organisationSettings)
      .where(eq(organisationSettings.organizationId, organisationId))
      .limit(1),
    db
      .select({
        name: organisationShift.name,
        start: organisationShift.startTime,
        end: organisationShift.endTime,
      })
      .from(organisationShift)
      .where(eq(organisationShift.organizationId, organisationId))
      .orderBy(asc(organisationShift.startTime)),
  ]);

  return {
    timezone: row?.timezone ?? DEFAULT_ORGANISATION_SETTINGS.timezone,
    day_start: row ? toClock(row.dayStart) : DEFAULT_ORGANISATION_SETTINGS.day_start,
    shifts: shifts.map((shift) => ({
      name: shift.name,
      start: toClock(shift.start),
      end: toClock(shift.end),
    })),
  };
}

/**
 * Saves the given settings, leaving the rest unchanged. Creates the settings row on first
 * save; a given shift list replaces the previous one entirely, in the same transaction.
 */
export function updateSettingsQuery(organisationId: string, values: UpdateOrganisationSettingsInput) {
  return db.transaction(async (tx) => {
    const columns: { timezone?: string; dayStart?: string } = {};

    if (values.timezone !== undefined) {
      columns.timezone = values.timezone;
    }
    if (values.day_start !== undefined) {
      columns.dayStart = values.day_start;
    }

    if (Object.keys(columns).length > 0) {
      await tx
        .insert(organisationSettings)
        .values({
          timezone: DEFAULT_ORGANISATION_SETTINGS.timezone,
          dayStart: DEFAULT_ORGANISATION_SETTINGS.day_start,
          ...columns,
          organizationId: organisationId,
        })
        .onConflictDoUpdate({ target: organisationSettings.organizationId, set: columns });
    }

    if (values.shifts !== undefined) {
      await tx.delete(organisationShift).where(eq(organisationShift.organizationId, organisationId));
      if (values.shifts.length > 0) {
        await tx.insert(organisationShift).values(
          values.shifts.map((shift) => ({
            id: crypto.randomUUID(),
            organizationId: organisationId,
            name: shift.name.trim(),
            startTime: shift.start,
            endTime: shift.end,
          })),
        );
      }
    }
  });
}

/** What time-range resolution needs: the organisation's timezone and production-day start. */
export async function findCalendarQuery(organisationId: string): Promise<Calendar> {
  const [row] = await db
    .select({ timezone: organisationSettings.timezone, dayStart: organisationSettings.dayStart })
    .from(organisationSettings)
    .where(eq(organisationSettings.organizationId, organisationId))
    .limit(1);

  return {
    organisationId,
    timezone: row?.timezone ?? DEFAULT_ORGANISATION_SETTINGS.timezone,
    dayStart: row ? toClock(row.dayStart) : DEFAULT_ORGANISATION_SETTINGS.day_start,
  };
}
