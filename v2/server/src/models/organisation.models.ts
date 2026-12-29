import {
  DEFAULT_ORGANISATION_SETTINGS,
  type OrganisationSettingsFields,
  type UpdateOrganisationSettingsInput,
} from '@vizibble/shared/organisation';
import { asc, eq, ne, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { db } from '@/db/client';
import { organisationShift } from '@/db/schema';
import type { Calendar } from '@/lib/analytics/time-range';
import { and } from 'drizzle-orm';

import { member, organization } from '@/db/schema';

import { user } from '@/db/schema';

/** PostgreSQL returns `time` as "HH:MM:SS"; the API uses "HH:MM". */
const toClock = (value: string) => value.slice(0, 5);

/** All settings for an organisation; defaults when none have been saved yet. */
export async function findSettingsQuery(organisationId: string): Promise<OrganisationSettingsFields> {
  const [[row], shifts] = await Promise.all([
    db
      .select({ timezone: organization.timezone, dayStart: organization.dayStart })
      .from(organization)
      .where(eq(organization.id, organisationId))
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

/** Saves the given settings, leaving the rest unchanged; a given shift list replaces the previous one. */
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
      await tx.update(organization).set(columns).where(eq(organization.id, organisationId));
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
    .select({ timezone: organization.timezone, dayStart: organization.dayStart })
    .from(organization)
    .where(eq(organization.id, organisationId))
    .limit(1);

  return {
    organisationId,
    timezone: row?.timezone ?? DEFAULT_ORGANISATION_SETTINGS.timezone,
    dayStart: row ? toClock(row.dayStart) : DEFAULT_ORGANISATION_SETTINGS.day_start,
  };
}

/** The user's membership in an organisation, or undefined when they aren't a member. */
export async function findMembershipQuery(organisationId: string, userId: string) {
  const [membership] = await db
    .select({ role: member.role })
    .from(member)
    .where(and(eq(member.organizationId, organisationId), eq(member.userId, userId)))
    .limit(1);

  return membership;
}

export async function findOrganisationBrandingQuery(organisationId: string) {
  const [row] = await db
    .select({ name: organization.name, logo: organization.logo, emailLogo: organization.emailLogo })
    .from(organization)
    .where(eq(organization.id, organisationId))
    .limit(1);

  return {
    name: row?.name ?? 'Vizibble',
    logo: row?.logo ?? null,
    emailLogo: row?.emailLogo ?? null,
  };
}

export async function isAvatarInUseQuery(url: string) {
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.image, url)).limit(1);

  return Boolean(row);
}

export async function isLogoInUseQuery(url: string) {
  const [row] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.logo, url))
    .limit(1);

  return Boolean(row);
}

/**
 * Saves the new logo and returns the one it replaced, or undefined if there is no such organisation.
 * The row is locked so that two uploads at once each see the other's file and neither is left behind.
 */
export async function replaceOrganisationLogoQuery(
  organisationId: string,
  logo: string | null,
  emailLogo: string | null,
) {
  return db.transaction(async (tx) => {
    const [previous] = await tx
      .select({ logo: organization.logo })
      .from(organization)
      .where(eq(organization.id, organisationId))
      .for('update');

    if (previous) {
      await tx.update(organization).set({ logo, emailLogo }).where(eq(organization.id, organisationId));
    }

    return previous;
  });
}

export async function findUserEmailQuery(userId: string) {
  const [row] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId)).limit(1);

  return row?.email;
}

/** Whether some organisation would be left without an owner if this person went. */
export async function isSoleOwnerQuery(userId: string) {
  const other = alias(member, 'other');

  // A member can hold several roles, stored as "owner,manager".
  const isOwner = (table: typeof member | typeof other) =>
    sql`'owner' = any(string_to_array(${table.role}, ','))`;

  const [row] = await db
    .select({ id: member.id })
    .from(member)
    .where(
      and(
        eq(member.userId, userId),
        isOwner(member),
        notExists(
          db
            .select({ id: other.id })
            .from(other)
            .where(
              and(eq(other.organizationId, member.organizationId), ne(other.userId, userId), isOwner(other)),
            ),
        ),
      ),
    )
    .limit(1);

  return Boolean(row);
}
