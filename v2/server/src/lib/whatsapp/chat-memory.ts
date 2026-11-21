import { decrypt, encrypt } from '@/lib/auth/secure-box';
import { aiKey, aiEnv as env, sharedRedis } from '@/lib/config/ai-config';

// Recent messages live in Redis, encrypted, and expire after SESSION_IDLE_MINUTES of silence:
// every exchange pushes the expiry forward, so an active chat keeps its memory and an idle one
// is forgotten without any cleanup job. Nothing about the conversation text reaches Postgres.

// Keep recent turns capped at 12 messages and expire after silence
const HISTORY_MESSAGES = 12;

const chatKey = (identityId: string) => aiKey('chat', identityId);

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

export async function loadChat(identityId: string): Promise<ChatTurn[]> {
  const stored = await sharedRedis.lrange(chatKey(identityId), 0, -1);

  const turns: ChatTurn[] = [];

  for (const entry of stored) {
    try {
      const turn = JSON.parse(decrypt(entry, env().VERA_ENCRYPTION_KEY)) as ChatTurn;

      if (turn.role === 'user' || turn.role === 'assistant') {
        turns.push(turn);
      }
    } catch {
      // An entry from an old key or a corrupt one is skipped rather than breaking the chat.
    }
  }

  return turns;
}

export async function rememberExchange(identityId: string, user: string, assistant: string) {
  const encryptionKey = env().VERA_ENCRYPTION_KEY;

  const seal = (turn: ChatTurn) => encrypt(JSON.stringify(turn), encryptionKey);

  await sharedRedis
    .multi()
    .rpush(
      chatKey(identityId),
      seal({ role: 'user', content: user }),
      seal({ role: 'assistant', content: assistant }),
    )
    .ltrim(chatKey(identityId), -HISTORY_MESSAGES, -1)
    .pexpire(chatKey(identityId), env().SESSION_IDLE_MINUTES * 60_000)
    .exec();
}

export async function forgetChat(identityId: string) {
  await sharedRedis.del(chatKey(identityId));
}

/**
 * Runs `work` for one person at a time. Two quick messages from the same number would
 * otherwise run in parallel and read the same history; the second waits for the first, and a
 * wait that runs out throws so the queue retries the job later.
 */
export async function withIdentityLock<T>(identityId: string, work: () => Promise<T>): Promise<T> {
  const lockKey = aiKey('lock', identityId);

  const token = crypto.randomUUID();

  const deadline = Date.now() + 45_000;

  while (true) {
    if (await sharedRedis.set(lockKey, token, 'PX', 120_000, 'NX')) {
      break;
    }
    if (Date.now() > deadline) {
      throw new Error('Another message from this person is still being answered');
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  try {
    return await work();
  } finally {
    // Only release our own lock: it may have expired and been taken by someone else.
    await sharedRedis.eval(
      'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0',
      1,
      lockKey,
      token,
    );
  }
}
