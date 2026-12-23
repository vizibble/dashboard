import { z } from 'zod';

import type { InboundMessageJob } from '@/queues/whatsapp.queue';

// Only the fields Vera uses; everything else in Meta's payload is ignored.
const TAPPED_REPLY: Partial<Record<string, string>> = { approve: 'YES', decline: 'NO' };

const payloadSchema = z.object({
  object: z.string(),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          field: z.string(),
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }).optional(),
            messages: z
              .array(
                z.object({
                  id: z.string(),
                  from: z.string(),
                  timestamp: z.string(),
                  type: z.string(),
                  text: z.object({ body: z.string() }).optional(),
                  audio: z.object({ id: z.string() }).optional(),
                  interactive: z
                    .object({
                      button_reply: z.object({ id: z.string() }).optional(),
                    })
                    .optional(),
                }),
              )
              .optional(),
            statuses: z.array(z.object({ id: z.string(), status: z.string() })).optional(),
          }),
        }),
      ),
    }),
  ),
});

export type ParsedWebhook = {
  messages: Omit<InboundMessageJob, 'eventId'>[];
  statuses: { messageId: string; status: string }[];
};

/** Ignores events for any other number on the same Meta app (shared app secrets). */
export function parseWebhook(body: unknown, phoneNumberId?: string): ParsedWebhook | null {
  const parsed = payloadSchema.safeParse(body);

  if (!parsed.success || parsed.data.object !== 'whatsapp_business_account') {
    return null;
  }
  const result: ParsedWebhook = { messages: [], statuses: [] };

  for (const entry of parsed.data.entry) {
    for (const change of entry.changes) {
      if (change.field !== 'messages') {
        continue;
      }
      if (phoneNumberId && change.value.metadata?.phone_number_id !== phoneNumberId) {
        continue;
      }
      for (const m of change.value.messages ?? []) {
        // A tapped approval button is treated exactly like typing YES or NO.
        const tapped = m.interactive?.button_reply?.id;

        const tappedText = TAPPED_REPLY[tapped ?? ''] ?? null;

        const isText = m.type === 'text' || tappedText !== null;

        result.messages.push({
          messageId: m.id,
          from: m.from,
          type: isText ? 'text' : m.type,
          text: tappedText ?? (m.type === 'text' ? (m.text?.body ?? null) : null),
          mediaId: m.audio?.id,
          receivedAt: new Date(Number(m.timestamp) * 1000).toISOString(),
        });
      }
      for (const s of change.value.statuses ?? []) {
        result.statuses.push({ messageId: s.id, status: s.status });
      }
    }
  }

  return result;
}
