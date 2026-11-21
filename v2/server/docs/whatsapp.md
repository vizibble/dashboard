# WhatsApp assistant

The WhatsApp side of the AI integration lives in this server. Vera (the MCP server, see [Vera/README.md](../../Vera/README.md)) supplies the tools; everything else is here and uses the server's own Postgres and Redis.

```
Meta ─► POST /webhooks/whatsapp ─► verify signature ─► record delivery ─► BullMQ queue ─► 200
                                                                              │
worker ◄──────────────────────────────────────────────────────────────────────┘
  └─► assistant (OpenAI Agents SDK) ──MCP──► Vera (internal port) ──► integration API ──► Postgres
  └─► reply via the WhatsApp Cloud API
```

## Where the code is

| Part                                              | File                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Webhook route and controller                      | `routes/whatsapp.routes.ts`, `controllers/whatsapp.controllers.ts`                                                       |
| Queues and workers                                | `queues/whatsapp.queue.ts`, `workers/whatsapp.worker.ts`, `queues/maintenance.queue.ts`, `workers/maintenance.worker.ts` |
| Tables and queries                                | `db/schema.ts` (`ai_*`), `models/whatsapp.models.ts`                                                                     |
| Handling one message, linking, approvals          | `lib/whatsapp/inbound.ts`, `lib/whatsapp/identity.ts`                                                                    |
| Chat memory and the per-person lock               | `lib/whatsapp/chat-memory.ts`                                                                                            |
| Cloud API (send, buttons, typing, images)         | `lib/whatsapp/cloud-api.ts`                                                                                              |
| The assistant, its prompt and the chat-only tools | `lib/assistant/agent.ts`, `lib/assistant/local-tools.ts`, `lib/assistant/guardrails.ts`                                  |
| Configuration                                     | `lib/config/env.ts` (`AI_INTEGRATIONS`), `lib/config/ai-config.ts`                                                       |

## Turning it on

`AI_INTEGRATIONS_ENABLED=true|false` (default `false`) switches the integration API, the audit endpoint and this assistant. Nothing here can stop the server from starting or deploying:

- If it is on but `VERA_SERVICE_TOKEN` is missing, AI stays off and the server logs why.
- WhatsApp is a second gate. It turns on only when `WHATSAPP_ENABLED=true` and `OPENAI_API_KEY`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` are all set. Otherwise it stays off and the log names the missing key.
- The key that encrypts stored grants, numbers and chat memory is derived from `BETTER_AUTH_SECRET` unless `AI_ENCRYPTION_KEY` is set.

Other settings: `VERA_INTERNAL_URL` (where the worker reaches Vera's internal port, default `http://127.0.0.1:4101`), `AI_API_URL` (where it reaches the integration API, default this server), `VERA_MCP_URL` (the public MCP address, default `<BETTER_AUTH_URL>/mcp`), `VERA_WHATSAPP_NUMBER`, `AI_MODEL`, `AI_MODEL_FAST` (optional cheaper model for short messages), `SESSION_IDLE_MINUTES`, `AGENT_TIMEOUT_MS`, `AI_WORKER_CONCURRENCY`.

## Set up WhatsApp (Meta Cloud API)

1. In Meta for Developers, create an app with the WhatsApp product and add a business phone number.
2. Create a system user with a permanent token (`whatsapp_business_messaging`): this is `WHATSAPP_ACCESS_TOKEN`. Note `WHATSAPP_PHONE_NUMBER_ID` and the app secret (`WHATSAPP_APP_SECRET`).
3. Configure the webhook: callback `https://<your domain>/webhooks/whatsapp`, verify token = `WHATSAPP_VERIFY_TOKEN`. Subscribe to `messages`.
4. Set `WHATSAPP_ENABLED=true`, `OPENAI_API_KEY` and `VERA_WHATSAPP_NUMBER` (the display number).
5. Users link their number from **Integrations → WhatsApp → Connect** and send the `LINK XXXX-XXXX` code. **UNLINK** disconnects. Tap **Yes** or **No** (or type YES or NO) to approve or decline a change.

Vera only replies to messages users send, so it stays inside WhatsApp's 24-hour customer-service window and needs no message templates.

## How a message is handled

- The webhook checks Meta's HMAC signature on the raw bytes (constant time), ignores other phone-number ids, records the delivery id (so a redelivery is dropped) and queues the message.
- The worker takes the person's lock, so two quick messages are answered in order, then runs the assistant. The assistant connects to Vera with the person's WhatsApp grant, so the integration API applies **their** role to every call.
- Any change pauses for approval. The sentence shown comes from Vera's `describe_change`. The paused run is stored encrypted for 10 minutes and resumes on YES.
- The assistant never shows tool names, ids or errors; replies are scrubbed as a last guard.

## Data we keep

Keep metadata, not content; expire by default; encrypt what identifies a person.

| Kept                                                                                                                                                                  | Where    | For how long                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------- |
| Linked number (encrypted, plus a keyed hash) and the encrypted grant token                                                                                            | Postgres | Until unlinked, then deleted      |
| A change waiting for YES or NO, encrypted                                                                                                                             | Postgres | 10 minutes                        |
| Recent chat messages, encrypted                                                                                                                                       | Redis    | `SESSION_IDLE_MINUTES` of silence |
| Audit of AI activity, one row per API call a tool makes: tool name, outcome, timing, user, organisation. Written by this server; no inputs, no results, no error text | Postgres | 90 days                           |
| WhatsApp delivery id, type and status, for de-duplication. No payload                                                                                                 | Postgres | 7 days                            |

Not stored: chat text in Postgres, raw Meta payloads, media, tool inputs or results, plain-text phone numbers. Unlinking deletes the identity, its pending approval and its chat memory. An hourly job applies the retention periods.

**Plant readings are used only to serve the customer.** They are not used for training, other analytics, or shared. If that changes, update the privacy policy and notify customers first.

## Local development

Run the server, the worker and Vera (`cd Vera && bun run dev`), with `AI_INTEGRATIONS_ENABLED=true`, `VERA_SERVICE_TOKEN` and the WhatsApp keys in `server/.env`. Meta's webhook needs a public tunnel (for example cloudflared or ngrok) pointing at `/webhooks/whatsapp`.
