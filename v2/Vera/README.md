# Vera: Vizibble's MCP server

Vera lets people work with their industrial IoT data from any AI assistant that supports **remote MCP** (ChatGPT, Claude, Gemini-based tools and others). It is a small, **stateless** server: it has no database and no queue. Everything it reads or writes goes through the main server's integration API, which checks the person's role on every call.

```
Claude / ChatGPT / any MCP client ── MCP + OAuth ──► Vera ──► main server (/api/v2/integrations/v1) ──► Postgres
                                                      ▲
WhatsApp ─► main server (webhook, queue, worker) ─────┘  the worker's assistant calls Vera over MCP too
```

The main server owns all storage and the WhatsApp side (webhook, queue, assistant, chat memory). Vera is only the tools. Because it is stateless, run as many copies as you like behind a load balancer.

## Tools (52)

- **Reads:** organisations, locations, devices with connectivity, metrics, latest readings, telemetry history, device comparisons, metric summaries against the previous period, dashboards, templates, metric catalogue, settings, alerts (list, details, history), reports (list, details, run history).
- **Complex questions:** `query_metrics` runs up to 8 queries in one call, with computed highlights and change against the previous period.
- **Changes:** locations, devices, templates and their parameters, dashboards and widgets, custom metrics, organisation settings, alerts and reports (create, edit, pause or resume, delete; reports can also be sent now).

Tools return computed highlights (trend, extremes, % change, rankings), so answers never depend on model arithmetic. Two chat-only tools, `send_chart` and `select_organisation`, live in the main server's WhatsApp assistant, not here.

## Two ways in

- **`/mcp` (public).** OAuth 2.1 resource server. Tokens are issued by the main server's Better Auth and verified here against its JWKS (issuer, audience, `at+jwt`, expiry, scope). The consent screen offers a separate `vizibble:write` scope.
- **The internal endpoint (port 4101, internal only).** For the main server's WhatsApp worker. It is a separate listener that is never published or proxied, so public traffic cannot reach it at all. It needs the shared service token plus the user's WhatsApp grant, and also offers `describe_change`, which gives the sentence shown to the user for approval.

**Audit** is written by the main server, not by Vera: every API call a tool makes carries the tool's name (`x-vizibble-tool`), and the integration API records it with the user, organisation, outcome and timing. A misbehaving Vera cannot skip or falsify it, and no inputs, results or error text are stored.

**Contracts** come straight from the main server's `shared` package (`@vizibble/shared`), not copies, so a change to an API shape is a type error here rather than a runtime surprise.

## Safety model

| Concern          | How it's handled                                                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who is asking    | A verified OAuth JWT (public), or the service token plus a WhatsApp grant (internal)                                                                                      |
| What they may do | The main API re-checks membership and role on **every** call. Organisation ids from a model are only requests                                                             |
| Revocation       | Disconnecting or unlinking blocks the **next** call                                                                                                                       |
| Changes          | MCP: a separate `vizibble:write` consent, and write tools are marked non-read-only or destructive so clients ask each time. WhatsApp: every write needs the user's YES    |
| Alerts, reports  | Made or edited through an AI channel they notify or email **only the user asking**, and reports use email-safe blocks only. The main server enforces this, not the prompt |
| Never offered    | Members and roles, deleting organisations, device keys, arbitrary HTTP or SQL                                                                                             |
| Prompt injection | Tool results are data, there are no hidden capabilities, and authorisation lives outside the model                                                                        |
| Abuse            | Per-token and per-IP rate limits, 256 KB body limit, bounded ranges and result sizes                                                                                      |
| Transport        | MCP `Origin` and `Host` validation, `no-store` responses, asymmetric-only JWT algorithms, constant-time service-token check                                               |

ChatGPT, Claude and other clients keep their own conversations under their own providers' terms. Vizibble sees only the tool calls.

## Run locally

```sh
docker compose -f infra/docker-compose.dev.yml up -d
cd server && bun run dev       # the main server
cp Vera/.env.example Vera/.env # fill in the service token
cd Vera && bun run dev         # Vera on :4100
```

In `server/.env` add:

```sh
AI_INTEGRATIONS_ENABLED=true
VERA_SERVICE_TOKEN=<openssl rand -base64 48>   # the same value as VIZIBBLE_SERVICE_TOKEN in Vera/.env
VERA_MCP_URL=http://localhost:4100/mcp
```

Test with `npx @modelcontextprotocol/inspector` against `http://localhost:4100/mcp`. For WhatsApp see [server/docs/whatsapp.md](../server/docs/whatsapp.md).

## Production

Vera is a container in the same compose stack, started with the `ai` profile and routed by the same Caddy and domain (`/mcp` and `/.well-known/oauth-protected-resource*`). See [infra/README.md](../infra/README.md).

## Connect an AI assistant

In Vizibble, open **Integrations** to copy the connector address. In the assistant's connector, app or integration settings, add a **custom connector (remote MCP server)**, paste the address and sign in. On the consent screen, tick **Also allow it to make changes** only if you want edits. Connections appear under **Integrations**, where you can disconnect them.

`/mcp` answers CORS preflights and accepts any origin by default because it uses bearer tokens, not cookies. Set `MCP_ALLOWED_ORIGINS` to a hostname list to restrict browser clients.

## List Vera in connector directories

Anthropic's connector directory and OpenAI's app directory both accept a remote MCP server. Check each directory's current rules before submitting; they change.

- Public HTTPS endpoint, OAuth with PKCE, and a stable production deployment.
- Every tool has a title and read-only or destructive annotations ([src/mcp/server.ts](src/mcp/server.ts)).
- Public privacy policy and terms: set `VERA_PRIVACY_URL`, `VERA_TERMS_URL` and `VERA_DOCS_URL`; they are published in the OAuth resource metadata.
- Listing assets: name, description, logo, screenshots and a test account with sample data for reviewers.

## Configuration

See [.env.example](.env.example). Every variable is validated at start-up ([src/core/config.ts](src/core/config.ts)); Vera refuses to start with an invalid configuration.
