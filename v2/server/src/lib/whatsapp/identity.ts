import { decrypt, encrypt, hashIdentifier } from '@/lib/auth/secure-box';
import { aiEnv as env } from '@/lib/config/ai-config';
import { forgetChat } from '@/lib/whatsapp/chat-memory';
import {
  deleteIdentityQuery,
  findIdentityByHashQuery,
  replaceIdentityQuery,
  takePendingApprovalQuery,
  touchIdentityQuery,
  upsertPendingApprovalQuery,
} from '@/models/whatsapp.models';

export type LinkedIdentity = {
  id: string;
  userId: string;
  grantToken: string;
  defaultOrganisationId: string | null;
  activeOrganisationId: string | null;
};

function phoneHash(phone: string) {
  return hashIdentifier(`whatsapp:${phone}`, env().VERA_ENCRYPTION_KEY);
}

export async function findLinkedIdentity(phone: string): Promise<LinkedIdentity | null> {
  const row = await findIdentityByHashQuery(phoneHash(phone));

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    userId: row.userId,
    grantToken: decrypt(row.grantTokenEncrypted, env().VERA_ENCRYPTION_KEY),
    defaultOrganisationId: row.defaultOrganisationId,
    activeOrganisationId: row.activeOrganisationId,
  };
}

/** Stores a new link. Any earlier link for the same number is deleted along with its chat. */
export async function saveLinkedIdentity(
  phone: string,
  grant: { grantId: string; grantToken: string; userId: string; defaultOrganisationId: string | null },
) {
  const key = env().VERA_ENCRYPTION_KEY;

  const replaced = await replaceIdentityQuery({
    id: crypto.randomUUID(),
    externalIdHash: phoneHash(phone),
    externalIdEncrypted: encrypt(phone, key),
    userId: grant.userId,
    grantId: grant.grantId,
    grantTokenEncrypted: encrypt(grant.grantToken, key),
    defaultOrganisationId: grant.defaultOrganisationId,
    activeOrganisationId: grant.defaultOrganisationId,
  });

  await Promise.all(replaced.map(forgetChat));
}

/** Unlinking is a real delete: the identity, its pending approval and its chat are gone. */
export async function unlinkIdentity(identityId: string) {
  await deleteIdentityQuery(identityId);
  await forgetChat(identityId);
}

export const updateIdentityActivity = touchIdentityQuery;

// --- Changes waiting for the user's YES/NO ---------------------------------------------------

const APPROVAL_TTL_MS = 10 * 60 * 1000;

export async function savePendingApproval(identityId: string, summary: string, state: string) {
  await upsertPendingApprovalQuery({
    id: crypto.randomUUID(),
    identityId,
    summary,
    stateEncrypted: encrypt(state, env().VERA_ENCRYPTION_KEY),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + APPROVAL_TTL_MS),
  });
}

/** Removes and returns the live proposal; an expired one is just removed. */
export async function takePendingApproval(identityId: string) {
  const row = await takePendingApprovalQuery(identityId);

  if (!row || row.expiresAt.getTime() < Date.now()) {
    return null;
  }

  return { summary: row.summary, state: decrypt(row.stateEncrypted, env().VERA_ENCRYPTION_KEY) };
}
