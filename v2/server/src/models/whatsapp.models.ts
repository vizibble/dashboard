import { eq, lt, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { aiPendingApproval, aiToolCall, aiWebhookEvent, aiWhatsappIdentity } from '@/db/schema';

// --- Linked WhatsApp numbers ---------------------------------------------------------------

export type IdentityRow = typeof aiWhatsappIdentity.$inferSelect;

export async function findIdentityByHashQuery(externalIdHash: string) {
  const [row] = await db
    .select()
    .from(aiWhatsappIdentity)
    .where(eq(aiWhatsappIdentity.externalIdHash, externalIdHash))
    .limit(1);

  return row ?? null;
}

/** Stores a new link, replacing any earlier one for the same number. Returns the replaced ids. */
export async function replaceIdentityQuery(values: typeof aiWhatsappIdentity.$inferInsert) {
  return db.transaction(async (tx) => {
    const removed = await tx
      .delete(aiWhatsappIdentity)
      .where(eq(aiWhatsappIdentity.externalIdHash, values.externalIdHash))
      .returning({ id: aiWhatsappIdentity.id });

    await tx.insert(aiWhatsappIdentity).values(values);

    return removed.map((row) => row.id);
  });
}

/** A real delete: the pending approval goes with it (cascade). */
export async function deleteIdentityQuery(identityId: string) {
  await db.delete(aiWhatsappIdentity).where(eq(aiWhatsappIdentity.id, identityId));
}

export async function touchIdentityQuery(identityId: string, activeOrganisationId: string | null) {
  await db
    .update(aiWhatsappIdentity)
    .set({ lastSeenAt: sql`now()`, activeOrganisationId })
    .where(eq(aiWhatsappIdentity.id, identityId));
}

// --- Changes waiting for the user's YES/NO -------------------------------------------------

export async function upsertPendingApprovalQuery(values: typeof aiPendingApproval.$inferInsert) {
  const { id: _id, identityId: _identity, ...changes } = values;

  await db
    .insert(aiPendingApproval)
    .values(values)
    .onConflictDoUpdate({ target: aiPendingApproval.identityId, set: changes });
}

/** Removes and returns the identity's proposal (expired or not; the caller checks the time). */
export async function takePendingApprovalQuery(identityId: string) {
  const [row] = await db
    .delete(aiPendingApproval)
    .where(eq(aiPendingApproval.identityId, identityId))
    .returning();

  return row ?? null;
}

// --- WhatsApp deliveries (de-duplication only; no payload is stored) -----------------------

/** Records the event once; returns its id only the first time Meta delivers it. */
export async function recordWebhookEventQuery(
  kind: 'message' | 'status',
  externalId: string,
  messageType?: string,
) {
  const [row] = await db
    .insert(aiWebhookEvent)
    .values({ id: crypto.randomUUID(), kind, externalId, messageType })
    .onConflictDoNothing()
    .returning({ id: aiWebhookEvent.id });

  return row?.id;
}

export async function setWebhookEventStatusQuery(
  eventId: string,
  status: 'processed' | 'ignored' | 'failed',
  error?: string,
) {
  await db
    .update(aiWebhookEvent)
    .set({
      status,
      processedAt: sql`now()`,
      lastError: error?.slice(0, 500) ?? null,
      attempts: sql`${aiWebhookEvent.attempts} + 1`,
    })
    .where(eq(aiWebhookEvent.id, eventId));
}

export async function findWebhookEventStatusQuery(eventId: string) {
  const [row] = await db
    .select({ status: aiWebhookEvent.status })
    .from(aiWebhookEvent)
    .where(eq(aiWebhookEvent.id, eventId));

  return row?.status ?? null;
}

// --- Tool-call audit (names and outcomes only; written on behalf of Vera) ------------------

export async function insertToolCallQuery(values: Omit<typeof aiToolCall.$inferInsert, 'id' | 'createdAt'>) {
  await db.insert(aiToolCall).values({ id: crypto.randomUUID(), ...values });
}

// --- Retention -----------------------------------------------------------------------------

/** Removes rows past their retention period and proposals that have expired. */
export async function purgeExpiredQuery(retention: { webhookEventBefore: Date; toolCallBefore: Date }) {
  const [events, calls, approvals] = await Promise.all([
    db
      .delete(aiWebhookEvent)
      .where(lt(aiWebhookEvent.receivedAt, retention.webhookEventBefore))
      .returning({ id: aiWebhookEvent.id }),
    db
      .delete(aiToolCall)
      .where(lt(aiToolCall.createdAt, retention.toolCallBefore))
      .returning({ id: aiToolCall.id }),
    db
      .delete(aiPendingApproval)
      .where(lt(aiPendingApproval.expiresAt, new Date()))
      .returning({ id: aiPendingApproval.id }),
  ]);

  return { events: events.length, toolCalls: calls.length, approvals: approvals.length };
}
