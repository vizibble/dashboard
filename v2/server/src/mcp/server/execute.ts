import { logger, withLogContext } from '@/lib/core/logger';
import { increment, recordDuration } from '@/mcp/core/stats';
import { ToolError, type Tool, type ToolContext, type ToolResult } from '@/mcp/server/define-tool';
import { toToolError } from '@/mcp/server/results';

const MAX_RESULT_CHARACTERS = 60_000;

export type ToolOutcome =
  | { ok: true; result: ToolResult }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        details?: Record<string, unknown>;
      };
    };

/**
 * The single entry point for running a tool from any channel: allowlisted name, the tool's
 * own input validation and a result-size cap. The main server records the audit trail: every
 * API call a tool makes carries the tool's name (see the client), so Vera reports nothing itself.
 */
export async function executeTool(
  toolsByName: ReadonlyMap<string, Tool>,
  name: string,
  rawInput: unknown,
  context: ToolContext,
): Promise<ToolOutcome> {
  const started = performance.now();

  let outcome: ToolOutcome;

  try {
    const tool = toolsByName.get(name);

    if (!tool) {
      throw new ToolError('invalid_input', `Unknown tool "${name}".`);
    }
    const result = await withLogContext({ tool: name }, () => tool.execute(rawInput, context));

    if (JSON.stringify(result).length > MAX_RESULT_CHARACTERS) {
      increment('tool.result_too_large');
      throw new ToolError(
        'result_too_large',
        'Too much data for one answer. Narrow the period, machines or metrics.',
        {
          max_characters: MAX_RESULT_CHARACTERS,
          suggestion: 'Use a shorter range or narrower device/metric scope.',
        },
      );
    }
    outcome = { ok: true, result };
  } catch (error) {
    const toolError = toToolError(error);

    if (toolError.code === 'internal') {
      logger.error('Tool failed', { tool: name, error });
    }
    outcome = {
      ok: false,
      error: {
        code: toolError.code,
        message: toolError.message,
        details: toolError.details,
      },
    };
  }

  const durationMs = Math.round(performance.now() - started);

  audit(name, rawInput, context, outcome, durationMs);

  return outcome;
}

function audit(
  name: string,
  rawInput: unknown,
  context: ToolContext,
  outcome: ToolOutcome,
  durationMs: number,
) {
  const requested = (rawInput as { organisation_id?: unknown } | null)?.organisation_id;

  const organisationId = typeof requested === 'string' ? requested : (context.activeOrganisationId ?? null);

  const status = outcome.ok ? 'ok' : 'error';

  increment(`tool.${status}`);
  recordDuration(`tool.${name}`, durationMs);
  logger.info('Tool executed', {
    tool: name,
    status,
    durationMs,
    organisationId,
  });
}
