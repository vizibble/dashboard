import axios from 'axios';

import { aiEnv as env } from '@/lib/config/ai-config';

/** WhatsApp's limit is 4096 characters per text message. */
const MAX_TEXT_LENGTH = 4000;

export class WhatsappSendError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'WhatsappSendError';
  }
}

/** Splits at paragraph, then line, then word boundaries, so no answer is cut mid-sentence. */
function splitMessage(text: string, max = MAX_TEXT_LENGTH): string[] {
  const parts: string[] = [];

  let rest = text.trim();

  while (rest.length > max) {
    const window = rest.slice(0, max);

    const cut = Math.max(window.lastIndexOf('\n\n'), window.lastIndexOf('\n'), window.lastIndexOf(' '));

    const at = cut > max / 2 ? cut : max;

    parts.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) {
    parts.push(rest);
  }

  return parts;
}

interface SendResponse {
  messages?: { id?: string }[];
  error?: { message?: string };
}

async function post(payload: Record<string, unknown>): Promise<string> {
  const config = env();

  const response = await axios.post<SendResponse>(
    `${config.WHATSAPP_GRAPH_URL}/${config.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    { messaging_product: 'whatsapp', ...payload },
    {
      headers: { authorization: `Bearer ${config.WHATSAPP_ACCESS_TOKEN}` },
      timeout: 10_000,
      validateStatus: () => true,
    },
  );

  if (response.status >= 200 && response.status < 300) {
    return response.data?.messages?.[0]?.id ?? '';
  }
  const retryable = response.status === 429 || response.status >= 500;

  throw new WhatsappSendError(
    `WhatsApp send failed (${response.status}): ${response.data?.error?.message ?? 'unknown'}`,
    retryable,
  );
}

/**
 * Sends a free-form text reply through the official Meta WhatsApp Cloud API. Vera only ever
 * replies to a message the user just sent, which keeps it inside the 24-hour service window.
 * Long answers go out as several messages; the id of the last one is returned.
 */
export async function sendText(to: string, text: string): Promise<string> {
  let id = '';

  for (const body of splitMessage(text)) {
    id = await post({
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body },
    });
  }

  return id;
}

/** Reply buttons the user taps instead of typing. Ids come back as button replies. */
export async function sendApprovalButtons(to: string, body: string): Promise<string> {
  // Button messages are capped at 1024 characters; nobody should approve changes they can't see.
  if (body.length > 1024) {
    await sendText(to, body);
    body = 'Should I make these changes?';
  }

  return post({
    recipient_type: 'individual',
    to,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: body },
      action: {
        buttons: [
          { type: 'reply', reply: { id: 'approve', title: 'Yes, do it' } },
          { type: 'reply', reply: { id: 'decline', title: 'No, cancel' } },
        ],
      },
    },
  });
}

// Several minutes of a WhatsApp voice note; longer ones cost more to transcribe than a question needs.
const MAX_AUDIO_BYTES = 1_000_000;

/** Fetches a file the user sent: Meta gives a short-lived URL that needs the same token. */
export async function downloadMedia(mediaId: string): Promise<Buffer> {
  const config = env();

  const headers = { authorization: `Bearer ${config.WHATSAPP_ACCESS_TOKEN}` };

  const get = async (url: string) => {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });

    if (!response.ok) {
      throw new WhatsappSendError(
        `WhatsApp media download failed (${response.status})`,
        response.status === 429 || response.status >= 500,
      );
    }

    return response;
  };

  const media = (await (await get(`${config.WHATSAPP_GRAPH_URL}/${encodeURIComponent(mediaId)}`)).json()) as {
    url?: string;
    file_size?: number;
  };

  if (!media.url || (media.file_size ?? 0) > MAX_AUDIO_BYTES) {
    throw new WhatsappSendError('Voice note is missing or too long', false);
  }

  return Buffer.from(await (await get(media.url)).arrayBuffer());
}

/** Uploads a PNG to WhatsApp and returns its media id. */
async function uploadImage(png: Buffer): Promise<string> {
  const config = env();

  const form = new FormData();

  form.append('messaging_product', 'whatsapp');
  form.append('type', 'image/png');
  form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'chart.png');
  const response = await fetch(`${config.WHATSAPP_GRAPH_URL}/${config.WHATSAPP_PHONE_NUMBER_ID}/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${config.WHATSAPP_ACCESS_TOKEN}` },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });

  const data = (await response.json().catch(() => null)) as {
    id?: string;
    error?: { message?: string };
  } | null;

  if (response.ok && data?.id) {
    return data.id;
  }
  throw new WhatsappSendError(
    `WhatsApp media upload failed (${response.status}): ${data?.error?.message ?? 'unknown'}`,
    response.status === 429 || response.status >= 500,
  );
}

/** Sends a chart image with a short caption (WhatsApp captions are limited to 1024 characters). */
export async function sendImage(to: string, png: Buffer, caption: string): Promise<string> {
  const id = await uploadImage(png);

  return post({
    recipient_type: 'individual',
    to,
    type: 'image',
    image: { id, caption: caption.slice(0, 1000) },
  });
}

/** Ticks the user's message as read and shows "typing..." while Vera works (best effort). */
export async function showTyping(messageId: string): Promise<void> {
  try {
    await post({
      status: 'read',
      message_id: messageId,
      typing_indicator: { type: 'text' },
    });
  } catch {
    // Cosmetic: never fail an answer because the indicator couldn't be shown.
  }
}
