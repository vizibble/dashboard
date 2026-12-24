import type { Request, Response } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';

import { verifyMetaSignature } from '@/lib/auth/secure-box';
import { whatsappConfig } from '@/lib/config/ai-config';
import { logger } from '@/lib/core/logger';
import { parseWebhook, type ParsedWebhook } from '@/lib/whatsapp/webhook-payload';
import { recordWebhookEventQuery } from '@/models/whatsapp.models';
import { enqueueInboundMessage } from '@/queues/whatsapp.queue';

function sameSecret(given: unknown, expected: string | undefined) {
  if (typeof given !== 'string' || !expected) {
    return false;
  }
  const hash = (value: string) => createHash('sha256').update(value).digest();

  return timingSafeEqual(hash(given), hash(expected));
}

/** Persists each message once, then queues it. The AI work happens in the worker. */
async function acceptPayload(parsed: ParsedWebhook) {
  for (const inbound of parsed.messages) {
    const eventId = await recordWebhookEventQuery('message', inbound.messageId, inbound.type);

    // Already seen: Meta redelivered it, so it is not queued twice.
    if (!eventId) {
      continue;
    }
    // jobId = message id, so even a race between two deliveries queues it once.
    await enqueueInboundMessage({ eventId, ...inbound });
  }
  // Delivery and read receipts need no action: replies aren't stored, so there is nothing to update.
}

/** Meta's one-time verification handshake. */
export function verifyWhatsappWebhookController(req: Request, res: Response) {
  const config = whatsappConfig();

  const challenge = req.query['hub.challenge'];

  if (
    config &&
    req.query['hub.mode'] === 'subscribe' &&
    sameSecret(req.query['hub.verify_token'], config.verifyToken) &&
    typeof challenge === 'string' &&
    /^[A-Za-z0-9_-]{1,200}$/.test(challenge)
  ) {
    res.status(200).type('text/plain').send(challenge);

    return;
  }
  res.sendStatus(403);
}

/** Receives Meta's deliveries. The signature covers the exact bytes sent, so the body is raw. */
export async function receiveWhatsappWebhookController(req: Request, res: Response) {
  const config = whatsappConfig();

  if (!config) {
    res.sendStatus(404);

    return;
  }
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

  if (!verifyMetaSignature(raw, req.get('x-hub-signature-256'), config.appSecret)) {
    logger.warn('WhatsApp webhook signature rejected');
    res.sendStatus(401);

    return;
  }
  let body: unknown;

  try {
    body = JSON.parse(raw.toString('utf8'));
  } catch {
    res.sendStatus(400);

    return;
  }
  const parsed = parseWebhook(body, config.phoneNumberId);

  if (!parsed) {
    // Valid but irrelevant (another webhook field): acknowledge so Meta doesn't retry.
    res.sendStatus(200);

    return;
  }
  try {
    await acceptPayload(parsed);
    res.sendStatus(200);
  } catch (error) {
    logger.error('Failed to accept WhatsApp webhook', { error });
    // A 5xx makes Meta redeliver; de-duplication makes that safe.
    res.sendStatus(500);
  }
}
