import { and, eq, inArray, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { member, pushToken, user } from '@/db/schema';

/** A phone belongs to whoever signed in on it last. */
export async function savePushTokenQuery(userId: string, token: string) {
  await db
    .insert(pushToken)
    .values({ token, userId })
    .onConflictDoUpdate({ target: pushToken.token, set: { userId, updatedAt: sql`now()` } });
}

export async function removePushTokenQuery(userId: string, token: string) {
  await db.delete(pushToken).where(and(eq(pushToken.token, token), eq(pushToken.userId, userId)));
}

export async function deletePushTokensQuery(tokens: string[]) {
  await db.delete(pushToken).where(inArray(pushToken.token, tokens));
}

/** Phones of alert recipients who are still members of the organisation. */
export async function listPushTokensQuery(organisationId: string, emails: string[]) {
  const rows = await db
    .select({ token: pushToken.token })
    .from(pushToken)
    .innerJoin(user, eq(user.id, pushToken.userId))
    .innerJoin(member, and(eq(member.userId, user.id), eq(member.organizationId, organisationId)))
    .where(inArray(sql`lower(${user.email})`, emails));

  return rows.map((row) => row.token);
}
