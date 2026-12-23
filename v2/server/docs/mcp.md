# Vizibble MCP

The Vizibble MCP endpoint exposes typed read and write tools to MCP-compatible AI clients.

## Endpoint

- Public endpoint: `/mcp`
- OAuth protected-resource metadata: `/.well-known/oauth-protected-resource/mcp`
- Internal WhatsApp endpoint: `/internal/mcp`

## Authorization

- `vizibble:read` exposes read-only tools.
- `vizibble:write` also exposes write tools.
- Every call is re-authorized by the Vizibble main API.
- Write tools require explicit confirmation from the MCP client or WhatsApp assistant.

## Tool contract

Tool names are public API identifiers. Changing a name or an existing input field is a breaking change.

For compatibility:

- Add new optional input fields instead of changing existing fields.
- Do not rename or remove fields without a deprecation period.
- Preserve existing result fields.
- Add result fields as optional metadata.
- Mark destructive tools and write annotations accurately.
- Use Zod schemas for every input and shared response schema for every upstream response.

## Result limits

List tools should accept bounded `limit` values and return:

- `returned`
- `total`
- `truncated`

When a complete result would exceed the MCP response limit, `executeTool` returns `result_too_large` with a narrowing suggestion.

## Observability

MCP execution emits counters and structured logs for:

- Read and write tool exposure
- Read-only and write OAuth scopes
- Tool success and error counts
- Tool duration
- Result-size failures
