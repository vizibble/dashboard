import { eq } from 'drizzle-orm';

import { db } from '@/db/client';
import { user } from '@/db/schema';

export async function findUserEmailQuery(userId: string) {
  const [row] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId)).limit(1);

  return row?.email;
}
