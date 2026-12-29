import type { Redis } from 'ioredis';

/**
 * Guardrails around the WhatsApp assistant. Authorisation is not here: the main API
 * enforces it on every tool call. These keep the assistant on-topic, bounded and fair.
 */

const MAX_INPUT_CHARACTERS = 1000;

/** Per-user limits: a burst window and a daily cap. */
const LIMITS = [
  {
    window: 10 * 60,
    max: 20,
    message: "You're sending messages faster than I can answer. Please wait a few minutes.",
  },
  {
    window: 24 * 60 * 60,
    max: 200,
    message: "You've reached today's question limit. It resets within 24 hours.",
  },
];

export type InputCheck = { ok: true; text: string } | { ok: false; reply: string };

export function checkInput(raw: string | null): InputCheck {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim();

  if (!text) {
    return {
      ok: false,
      reply:
        'Send me a question about your devices, for example: *What is the current temperature of Line 6?*',
    };
  }
  if (text.length > MAX_INPUT_CHARACTERS) {
    return {
      ok: false,
      reply: `Please keep questions under ${MAX_INPUT_CHARACTERS} characters.`,
    };
  }

  return { ok: true, text };
}

// Same fixed-window counter the main server uses for auth rate limits.
const consumeScript = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
return count
`;

/** Returns a reply to send instead of answering, or null when the user is within limits. */
export async function checkRateLimit(redis: Redis, userKey: string): Promise<string | null> {
  for (const limit of LIMITS) {
    const count = (await redis.eval(
      consumeScript,
      1,
      `ai:rate:${limit.window}:${userKey}`,
      limit.window,
    )) as number;

    if (count > limit.max) {
      return limit.message;
    }
  }

  return null;
}

/** Models write Markdown; WhatsApp has its own: *bold*, _italic_, no headings or links. */
function toWhatsappFormat(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '*$1*')
    .replace(/__(.+?)__/g, '_$1_')
    .replace(/^#{1,6}\s+(.+)$/gm, '*$1*')
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n');
}

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

// The first group matches links and email addresses, which keep their underscores.
const INTERNAL_NAME = /(https?:\/\/\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)|`?\b(?:[a-z]+_)+[a-z]+\b`?/g;

/**
 * Last line of defence against internals reaching a phone: raw ids are removed and
 * snake_case names (tool and field names) are turned into plain words. The prompt tells the
 * model not to write them, and this catches the occasional slip. Links and email addresses are left as written.
 */
function scrubInternals(text: string): string {
  return (
    text
      .replace(/\s*\(\s*(?:id\s*[:=]\s*)?[0-9a-f]{8}-[0-9a-f-]{27}\s*\)/gi, '')
      .replace(UUID, '')
      // Spaced rather than removed, so a device named like "pump_no" keeps its name.
      .replace(
        INTERNAL_NAME,
        (name: string, kept?: string) => kept ?? name.replace(/`/g, '').replace(/_/g, ' '),
      )
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/ +([,.;:!?])/g, '$1')
  );
}

/** Final check on what is sent back: non-empty and in WhatsApp's format (long text is split on send). */
export function checkOutput(reply: string): string {
  const text = scrubInternals(toWhatsappFormat(reply)).trim();

  if (!text) {
    return "Sorry, I couldn't put an answer together. Please try rephrasing your question.";
  }

  return text;
}
