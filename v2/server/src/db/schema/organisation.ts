import { relations, sql } from 'drizzle-orm';
import { check, index, pgTable, text, time, timestamp, unique } from 'drizzle-orm/pg-core';

import { user } from './auth';
import { location } from './locations';

export const organization = pgTable('organization', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  emailLogo: text('email_logo'),
  // IANA zone for calendar days and time buckets. Telemetry itself is stored in UTC.
  timezone: text('timezone').default('UTC').notNull(),
  // Local time the production day starts (e.g. 06:00): "today", "yesterday", "this week"
  // and daily/weekly buckets run from this time rather than midnight.
  dayStart: time('day_start').default('00:00').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  metadata: text('metadata'),
});

export const member = pgTable(
  'member',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').default('member').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('member_organization_user_unique').on(table.organizationId, table.userId),
    index('member_userId_idx').on(table.userId),
  ],
);

export const invitation = pgTable(
  'invitation',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role'),
    status: text('status').default('pending').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    inviterId: text('inviter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [
    index('invitation_organizationId_idx').on(table.organizationId),
    index('invitation_email_idx').on(table.email),
  ],
);

export const organizationRelations = relations(organization, ({ many }) => ({
  members: many(member),
  invitations: many(invitation),
  locations: many(location),
}));

export const memberRelations = relations(member, ({ one }) => ({
  organization: one(organization, {
    fields: [member.organizationId],
    references: [organization.id],
  }),
  user: one(user, {
    fields: [member.userId],
    references: [user.id],
  }),
}));

export const invitationRelations = relations(invitation, ({ one }) => ({
  organization: one(organization, {
    fields: [invitation.organizationId],
    references: [organization.id],
  }),
  user: one(user, {
    fields: [invitation.inviterId],
    references: [user.id],
  }),
}));

/**
 * Named working shifts in local time. A shift whose end is not after its start crosses
 * midnight (22:00–06:00). Gaps between shifts are allowed (e.g. one 08:00–20:00 shift).
 */
export const organisationShift = pgTable(
  'organisation_shifts',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
  },
  (table) => [
    check('organisation_shifts_not_empty_check', sql`${table.startTime} <> ${table.endTime}`),
    unique('organisation_shifts_organization_name_unique').on(table.organizationId, table.name),
  ],
);
