import type { Redis } from 'ioredis';
import OpenAI from 'openai';

import {
  resumeAgent,
  runAgent,
  type AgentOutcome,
  type AgentTurn,
  type AssistantContext,
} from '@/lib/assistant/agent';
import { checkInput, checkRateLimit } from '@/lib/assistant/guardrails';
import { hashIdentifier } from '@/lib/auth/secure-box';
import { aiEnv as env } from '@/lib/config/ai-config';
import { logger, withLogContext } from '@/lib/core/logger';
import { loadChat, rememberExchange, withIdentityLock } from '@/lib/whatsapp/chat-memory';
import {
  sendApprovalButtons,
  sendImage,
  sendText,
  showTyping,
  WhatsappSendError,
} from '@/lib/whatsapp/cloud-api';
import {
  findLinkedIdentity,
  saveLinkedIdentity,
  savePendingApproval,
  takePendingApproval,
  unlinkIdentity,
  updateIdentityActivity,
} from '@/lib/whatsapp/identity';
import { vizibble, VizibbleApiError, type VizibbleClient } from '@/lib/whatsapp/integration-client';
import { findWebhookEventStatusQuery, setWebhookEventStatusQuery } from '@/models/whatsapp.models';
import type { InboundMessageJob } from '@/queues/whatsapp.queue';

/** YES approves, NO declines, anything else is neither. */
function approvalDecision(text: string) {
  if (APPROVE.test(text)) {
    return true;
  }

  return DECLINE.test(text) ? false : null;
}

export type InboundDeps = {
  api: VizibbleClient;
  redis: Redis;
  send: (to: string, text: string) => Promise<string>;
  sendApproval: (to: string, text: string) => Promise<string>;
  sendImage: (to: string, png: Buffer, caption: string) => Promise<string>;
  typing: (messageId: string) => Promise<void>;
  agent: (history: AgentTurn[], message: string, context: AssistantContext) => Promise<AgentOutcome>;
  resume: (state: string, approved: boolean, context: AssistantContext) => Promise<AgentOutcome>;
};

export const defaultDeps = (redis: Redis): InboundDeps => ({
  api: vizibble,
  redis,
  send: sendText,
  sendApproval: sendApprovalButtons,
  sendImage,
  typing: showTyping,
  agent: runAgent,
  resume: resumeAgent,
});

// "LINK ABCD-1234", "link: abcd 1234", or just the code as shown in the dashboard. A bare
// code must keep its dash so an ordinary eight-letter word is never mistaken for one.
const LINK_COMMAND = /^(?:link[\s:]*([a-z0-9]{4}[\s-]?[a-z0-9]{4})|([a-z0-9]{4}-[a-z0-9]{4}))[.!]?$/i;

/** Wrong codes per number before linking is paused, and for how long. */
const MAX_FAILED_LINKS = 5;

const FAILED_LINK_WINDOW_SECONDS = 60 * 60;

/** An unlinked number is told how to link at most this often, not on every message. */
const NOT_LINKED_REPLY_SECONDS = 6 * 60 * 60;

const UNLINK_COMMAND = /^(unlink|disconnect)$/i;

const APPROVE = /^(yes|y|confirm|approve)[.!]?$/i;

const DECLINE = /^(no|n|cancel)[.!]?$/i;

const HELP_COMMAND = /^(help|menu|\?|hi|hello|hey|start)[.!]?$/i;

const HELP =
  "I'm *Vera*, Vizibble's assistant. Ask me things like:\n• _What's the temperature on Line 6?_\n• _Which devices are offline?_\n• _Compare Line 5 and Line 6 power today_\n• _Create a location called Warehouse 2_ (I'll ask you to confirm)\n\nSend *UNLINK* to disconnect this number.";

const NOT_LINKED =
  "Hi, I'm *Vera*, Vizibble's assistant. This number isn't linked to a Vizibble account yet.\n\nIn Vizibble, open *Integrations → WhatsApp → Connect*, then send me the code shown there (it looks like *LINK ABCD-1234*).";

const RELINK =
  'Your WhatsApp is no longer connected to Vizibble. To reconnect, open *Integrations → WhatsApp → Connect* in Vizibble.';

const UNAVAILABLE = "Sorry, I can't answer right now. Please try again in a few minutes.";

const setEventStatus = setWebhookEventStatusQuery;

async function alreadyHandled(eventId: string) {
  const status = await findWebhookEventStatusQuery(eventId);

  return status === 'processed' || status === 'ignored';
}

/**
 * Handles one inbound WhatsApp message end to end. Throws only for failures worth retrying
 * (WhatsApp or AI provider temporarily unavailable); BullMQ retries with backoff.
 */
export async function handleInboundMessage(
  job: InboundMessageJob,
  deps: InboundDeps,
  isFinalAttempt: boolean,
): Promise<void> {
  if (await alreadyHandled(job.eventId)) {
    return;
  }

  // Per number, before anything is sent: stops code guessing and reply spam from any
  // number, linked or not. Over-limit messages are dropped without a (billable) reply.
  if (await checkRateLimit(deps.redis, `phone:${hashIdentifier(job.from, env().VERA_ENCRYPTION_KEY)}`)) {
    await setEventStatus(job.eventId, 'ignored', 'rate limited');

    return;
  }

  const reply = async (text: string) => {
    await deps.send(job.from, text);
  };

  // Non-text messages (images, voice, stickers…) get a short explanation.
  if (job.type !== 'text') {
    await reply('I can only read text messages for now. Please type your question.');
    await setEventStatus(job.eventId, 'ignored');

    return;
  }

  const text = job.text?.trim() ?? '';

  const phoneKey = hashIdentifier(job.from, env().VERA_ENCRYPTION_KEY);

  const linkMatch = LINK_COMMAND.exec(text);

  const linkCode = linkMatch ? (linkMatch[1] ?? linkMatch[2]) : undefined;

  if (linkCode !== undefined) {
    await linkAccount(job, linkCode, phoneKey, deps, reply);

    return;
  }

  const identity = await findLinkedIdentity(job.from);

  if (!identity) {
    // A phone number never grants access on its own. Explain once, then stay quiet so an
    // unknown sender can't make Vera send (billable) replies in a loop.
    const first = await deps.redis.set(`ai:notlinked:${phoneKey}`, '1', 'EX', NOT_LINKED_REPLY_SECONDS, 'NX');

    if (first) {
      await reply(NOT_LINKED);
    }
    await setEventStatus(job.eventId, 'ignored');

    return;
  }
  const delegation = {
    kind: 'grant' as const,
    grantToken: identity.grantToken,
  };

  // One message per person at a time, so a quick second message sees the first one's answer.
  await withIdentityLock(identity.id, () =>
    withLogContext(
      {
        channel: 'whatsapp',
        userId: identity.userId,
        correlationId: job.messageId,
      },
      async () => {
        if (UNLINK_COMMAND.test(text)) {
          await deps.api
            .revokeGrant(delegation)
            .catch((error) => logger.warn('Grant revoke failed', { error }));
          await unlinkIdentity(identity.id);
          await reply('Done. This number is no longer connected to Vizibble.');
          await setEventStatus(job.eventId, 'processed');

          return;
        }

        if (HELP_COMMAND.test(text)) {
          await reply(HELP);
          await setEventStatus(job.eventId, 'processed');

          return;
        }

        const input = checkInput(text);

        const limited = input.ok ? await checkRateLimit(deps.redis, identity.userId) : null;

        if (!input.ok) {
          await reply(input.reply);
          await setEventStatus(job.eventId, 'ignored');

          return;
        }
        if (limited) {
          await reply(limited);
          await setEventStatus(job.eventId, 'ignored');

          return;
        }

        // Confirms the grant is still live (unlinked in the dashboard, user removed…).
        try {
          await deps.api.me(delegation);
        } catch (error) {
          if (error instanceof VizibbleApiError && error.code === 'delegation_revoked') {
            await unlinkIdentity(identity.id);
            await reply(RELINK);
            await setEventStatus(job.eventId, 'processed');

            return;
          }
          throw error;
        }

        // Read tick and "typing..." while the assistant works.
        void deps.typing(job.messageId);

        const history = await loadChat(identity.id);

        const context: AssistantContext = {
          userId: identity.userId,
          delegation,
          api: deps.api,
          sendImage: async (png, caption) => {
            await deps.sendImage(job.from, png, caption);
          },
          requestId: job.messageId,
          activeOrganisationId: identity.activeOrganisationId,
          defaultOrganisationId: identity.defaultOrganisationId,
        };

        // A proposed change is waiting: YES runs it, NO declines it, anything else cancels it.
        const pending = await takePendingApproval(identity.id);

        const decision = pending ? approvalDecision(input.text) : null;

        let result: AgentOutcome;

        try {
          result =
            pending && decision !== null
              ? await deps.resume(pending.state, decision, context)
              : await deps.agent(
                  history,
                  pending ? `(The earlier proposed change was cancelled.) ${input.text}` : input.text,
                  context,
                );
        } catch (error) {
          if (isRetryable(error) && !isFinalAttempt) {
            throw error;
          }
          logger.error('Assistant failed', { error });
          await reply(UNAVAILABLE);
          await setEventStatus(job.eventId, 'failed', (error as Error).message);

          return;
        }

        let outgoing: string;

        if (result.kind === 'approval') {
          await savePendingApproval(identity.id, result.summary, result.state);
          outgoing = `I'm ready to:\n${result.summary}\n\nTap a button or reply *YES* or *NO*. This expires in 10 minutes.`;
        } else {
          outgoing = result.reply;
        }

        if (result.kind === 'approval') {
          await deps.sendApproval(job.from, outgoing);
        } else {
          await deps.send(job.from, outgoing);
        }
        await setEventStatus(job.eventId, 'processed');
        // Remembered only after the reply went out, and only in Redis (it expires on its own).
        await rememberExchange(identity.id, input.text, outgoing);
        await updateIdentityActivity(identity.id, context.activeOrganisationId ?? null);
      },
    ),
  );
}

async function linkAccount(
  job: InboundMessageJob,
  code: string,
  phoneKey: string,
  deps: InboundDeps,
  reply: (text: string) => Promise<void>,
) {
  // Codes are single use and expire in 10 minutes; this also caps guessing per number.
  const failuresKey = `ai:linkfail:${phoneKey}`;

  const failures = Number((await deps.redis.get(failuresKey)) ?? 0);

  if (failures >= MAX_FAILED_LINKS) {
    await reply(
      'Too many incorrect codes from this number. Please wait an hour, then create a new code in Vizibble under *Integrations → WhatsApp*.',
    );
    await setEventStatus(job.eventId, 'ignored', 'link locked');

    return;
  }
  try {
    const grant = await deps.api.completeWhatsappLink(code, job.from);

    await saveLinkedIdentity(job.from, {
      grantId: grant.grant_id,
      grantToken: grant.grant_token,
      userId: grant.user_id,
      defaultOrganisationId: grant.default_organisation_id,
    });
    const me = await deps.api.me({
      kind: 'grant',
      grantToken: grant.grant_token,
    });

    const organisation = me.organisations.find((o) => o.id === grant.default_organisation_id);

    await reply(
      `You're connected, ${me.user.name.split(' ')[0]}! I'm *Vera*, Vizibble's assistant.` +
        (organisation ? ` I'll answer about *${organisation.name}*.` : '') +
        `\n\nTry: _What is the current temperature of Line 6?_ or _Which devices are offline?_\nSend *UNLINK* any time to disconnect.`,
    );
    await deps.redis.del(failuresKey, `ai:notlinked:${phoneKey}`);
    await setEventStatus(job.eventId, 'processed');
  } catch (error) {
    if (error instanceof VizibbleApiError && error.code === 'invalid_request') {
      await deps.redis.multi().incr(failuresKey).expire(failuresKey, FAILED_LINK_WINDOW_SECONDS).exec();
      await reply(
        'That code is invalid or has expired. Generate a new one in Vizibble under *Integrations → WhatsApp*.',
      );
      await setEventStatus(job.eventId, 'processed');

      return;
    }
    throw error;
  }
}

function isRetryable(error: unknown) {
  if (error instanceof WhatsappSendError) {
    return error.retryable;
  }
  if (error instanceof OpenAI.APIConnectionError) {
    return true;
  }
  if (error instanceof OpenAI.APIError) {
    return error.status === 429 || (error.status ?? 0) >= 500;
  }

  return error instanceof VizibbleApiError && error.code === 'unavailable';
}
