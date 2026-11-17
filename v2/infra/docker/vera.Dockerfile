# Vera (the MCP server): stateless, no database. Build context: repository root.
FROM oven/bun:1.4.2-alpine AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY server/package.json server/
COPY client/package.json client/
COPY shared/package.json shared/
COPY Vera/package.json Vera/
RUN bun install --frozen-lockfile --production --filter '@vizibble/vera'

FROM oven/bun:1.4.2-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app ./
# The shared package supplies the API contracts Vera validates against
COPY shared ./shared
COPY Vera ./Vera
WORKDIR /app/Vera
USER bun
# 4100 is public (behind the proxy); 4101 is the internal endpoint and is never published
EXPOSE 4100 4101
HEALTHCHECK --interval=15s --timeout=5s --retries=4 CMD wget -qO- http://127.0.0.1:4100/health || exit 1
CMD ["bun", "src/index.ts"]
