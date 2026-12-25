import { logger } from '@/lib/core/logger';
import { deletePushTokensQuery, listPushTokensQuery } from '@/models/push.models';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** Expo takes at most this many messages in one request. */
const BATCH_SIZE = 100;

type Push = { title: string; body: string; data: Record<string, string> };

/**
 * Sends a notification to the recipients' phones. Best effort: the email is the record, so a
 * failure is logged and never fails (and so never repeats) the alert job.
 */
export async function sendPush(organisationId: string, emails: string[], push: Push) {
  try {
    const tokens = await listPushTokensQuery(organisationId, emails);

    for (let start = 0; start < tokens.length; start += BATCH_SIZE) {
      const batch = tokens.slice(start, start + BATCH_SIZE);

      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(batch.map((to) => ({ to, sound: 'default', ...push }))),
        signal: AbortSignal.timeout(10_000),
      });

      const result = (await response.json()) as { data?: { details?: { error?: string } }[] };

      // Expo answers in the order sent; drop phones that uninstalled the app.
      const gone = batch.filter((_, index) => result.data?.[index]?.details?.error === 'DeviceNotRegistered');

      if (gone.length > 0) {
        await deletePushTokensQuery(gone);
      }
    }
  } catch (error) {
    logger.error('Push notification failed', { error: error instanceof Error ? error.message : error });
  }
}
