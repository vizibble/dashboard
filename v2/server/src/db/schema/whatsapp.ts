import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

import { user } from './auth';
import { integrationGrant } from './integrations';
import { organization } from './organisation';

// --- AI integrations (Vera) -------------------------------------------------

/**
 * A WhatsApp number linked to a user. The number is stored encrypted (needed to reply) with a
 * keyed hash for lookups; the grant token is encrypted because Vera must present it on every
 * call. Unlinking deletes the row. Chat text is never stored here: recent messages live in
 * Redis and expire on their own.
 */
export const aiWhatsappIdentity = pgTable(
  'ai_whatsapp_identities',
  {
    id: text('id').primaryKey(),
    externalIdHash: text('external_id_hash').notNull().unique(),
    externalIdEncrypted: text('external_id_encrypted').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    grantId: text('grant_id')
      .notNull()
      .references(() => integrationGrant.id, { onDelete: 'cascade' }),
    grantTokenEncrypted: text('grant_token_encrypted').notNull(),
    defaultOrganisationId: text('default_organisation_id').references(() => organization.id, {
      onDelete: 'set null',
    }),
    // Organisation the user is currently asking about; re-validated on every call.
    activeOrganisationId: text('active_organisation_id').references(() => organization.id, {
      onDelete: 'set null',
    }),
    linkedAt: timestamp('linked_at', { withTimezone: true }).defaultNow().notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  },
  (table) => [index('ai_whatsapp_identities_user_idx').on(table.userId)],
);

/**
 * A change the assistant proposed and is waiting for the user to approve. Holds the paused
 * run, encrypted. One per identity; a newer proposal replaces it. Expires after minutes.
 */
export const aiPendingApproval = pgTable(
  'ai_pending_approvals',
  {
    id: text('id').primaryKey(),
    identityId: text('identity_id')
      .notNull()
      .unique()
      .references(() => aiWhatsappIdentity.id, { onDelete: 'cascade' }),
    summary: text('summary').notNull(),
    stateEncrypted: text('state_encrypted').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('ai_pending_approvals_expires_idx').on(table.expiresAt)],
);

/**
 * Audit of every tool run from any AI channel. Names and outcomes only, never inputs or data.
 * Intentionally has no foreign keys: the log must outlive deleted users, organisations and clients.
 */
export const aiToolCall = pgTable(
  'ai_tool_calls',
  {
    id: text('id').primaryKey(),
    channel: text('channel').notNull(),
    requestId: text('request_id'),
    userId: text('user_id').notNull(),
    organisationId: text('organisation_id'),
    clientId: text('client_id'),
    toolName: text('tool_name').notNull(),
    status: text('status').notNull(),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    durationMs: integer('duration_ms').notNull(),
    resultBytes: integer('result_bytes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('ai_tool_calls_channel_check', sql`${table.channel} in ('mcp', 'whatsapp')`),
    check('ai_tool_calls_status_check', sql`${table.status} in ('ok', 'error')`),
    index('ai_tool_calls_user_created_idx').on(table.userId, table.createdAt),
    index('ai_tool_calls_created_idx').on(table.createdAt),
  ],
);

/** One row per WhatsApp delivery, so a redelivered webhook is never processed twice. No payload. */
export const aiWebhookEvent = pgTable(
  'ai_webhook_events',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull(),
    // wamid for messages and statuses (a status shares its message's wamid, so kind is part of the key).
    externalId: text('external_id').notNull(),
    messageType: text('message_type'),
    status: text('status').notNull().default('received'),
    attempts: integer('attempts').default(0).notNull(),
    lastError: text('last_error'),
    receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    check('ai_webhook_events_kind_check', sql`${table.kind} in ('message', 'status')`),
    check(
      'ai_webhook_events_status_check',
      sql`${table.status} in ('received', 'processed', 'ignored', 'failed')`,
    ),
    uniqueIndex('ai_webhook_events_kind_external_unique').on(table.kind, table.externalId),
    index('ai_webhook_events_received_idx').on(table.receivedAt),
  ],
);
