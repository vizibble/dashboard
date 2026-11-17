import { and, eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { member, organization } from '@/db/schema';

/** The user's membership in an organisation, or undefined when they aren't a member. */
export async function findMembershipQuery(organisationId: string, userId: string) {
  const [membership] = await db
    .select({ role: member.role })
    .from(member)
    .where(and(eq(member.organizationId, organisationId), eq(member.userId, userId)))
    .limit(1);

  return membership;
}

export async function findOrganisationNameQuery(organisationId: string) {
  const [row] = await db
    .select({ name: organization.name })
    .from(organization)
    .where(eq(organization.id, organisationId))
    .limit(1);

  return row?.name ?? 'Vizibble';
}
