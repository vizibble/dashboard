# Deploying Vizibble

Everything runs with Docker Compose on any machine that has Docker installed.

| Container  | What it does                                                                   |
| ---------- | ------------------------------------------------------------------------------ |
| `web`      | Caddy: serves the React app, proxies `/api` to the API, handles HTTPS          |
| `api`      | Express + Better Auth                                                          |
| `worker`   | BullMQ worker: queued emails, and the WhatsApp assistant when enabled          |
| `vera`     | MCP server for AI clients (profile `ai`; stateless, no database)               |
| `migrate`  | Runs database migrations, then exits. `api` and `worker` wait for it to finish |
| `postgres` | Database (data kept in the `postgres-data` volume)                             |
| `redis`    | Email queue and auth rate limits (data kept in the `redis-data` volume)        |

Only `web` is exposed (ports 80 and 443). The app and API share one domain, so no CORS or cross-site cookies are involved. When AI is on, Caddy also sends `/mcp` and `/.well-known/oauth-protected-resource*` to `vera`, and `/webhooks/whatsapp` (Meta's webhook) to `api`.

## First deploy

```sh
cp infra/.env.example infra/.env # then fill it in
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
```

For a real server set `DOMAIN=app.example.com` and `PUBLIC_URL=https://app.example.com`, and point the domain's DNS at the server.
Caddy gets a certificate on first start. With `DOMAIN=localhost` it uses a local self-signed certificate, so the browser shows a warning.

## Updating

```sh
git pull
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
```

Migrations run automatically on every start.

### AI integration (Vera and WhatsApp)

Two parts, both **off by default** and neither can block a deploy:

- **Vera** is the MCP server for Claude, ChatGPT and other AI clients. It is its own small, stateless container.
- **The WhatsApp assistant** runs inside `api` (the webhook) and `worker` (the assistant). It reaches Vera over the internal network and keeps its data in the same Postgres and Redis.

To turn it on, set in `infra/.env`:

```sh
AI_INTEGRATIONS_ENABLED=true
COMPOSE_PROFILES=ai            # starts the vera container
VERA_SERVICE_TOKEN=<openssl rand -base64 48>
```

and redeploy. The connector address for AI clients is `https://<your domain>/mcp`. If `VERA_SERVICE_TOKEN` is missing the server still starts, with AI off and a log line saying why.

WhatsApp is a second switch: it turns on only when `WHATSAPP_ENABLED=true` and `OPENAI_API_KEY` and the four `WHATSAPP_*` values are set; otherwise it stays off and the API logs which key is missing. In Meta's app, set the webhook to `https://<your domain>/webhooks/whatsapp` with the same verify token and subscribe to `messages`.

Vera has a public port (4100, behind Caddy) and an internal port (4101) used only by the worker; the internal port is never published.

Details: [Vera/README.md](../Vera/README.md) (MCP server) and [server/docs/whatsapp.md](../server/docs/whatsapp.md) (WhatsApp assistant, data retention).

## Useful commands

```sh
docker compose -f infra/docker-compose.yml logs -f api worker     # follow logs
docker compose -f infra/docker-compose.yml up -d --scale worker=3 # more email workers
docker compose -f infra/docker-compose.yml exec postgres pg_dump -U vizibble vizibble > backup.sql
```

`PUBLIC_URL` is built into the client bundle, so rebuild (`--build`) after changing it.

## Local development

Run only Postgres and Redis in Docker, and the apps with Bun:

```sh
docker compose -f infra/docker-compose.dev.yml up -d
cd server && bun run dev        # API
cd server && bun run worker:dev # email worker
cd client && bun run dev        # client
cd Vera && bun run dev          # Vera, the MCP server on :4100 (only with AI on)
```

Set `REDIS_URL=redis://localhost:6379` and `DATABASE_URL=postgres://vizibble:vizibble@localhost:5432/vizibble` in `server/.env`. To use the AI integration locally, add `AI_INTEGRATIONS_ENABLED=true`, `VERA_SERVICE_TOKEN` and `VERA_MCP_URL=http://localhost:4100/mcp` to `server/.env`, copy `Vera/.env.example` to `Vera/.env` (same token), and run `cd Vera && bun run dev`.

Test MCP with `npx @modelcontextprotocol/inspector` pointed at `http://localhost:4100/mcp`. WhatsApp needs a public tunnel for Meta's webhook.
