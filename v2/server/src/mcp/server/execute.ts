import { logger, withLogContext } from '@/lib/core/logger';
import { increment, recordDuration } from '@/mcp/core/stats';
import { ToolError, type Tool, type ToolContext, type ToolResult } from '@/mcp/server/define-tool';
import { toToolError } from '@/mcp/server/results';

/** About 8,000 tokens: more than any one answer needs, and every later turn pays for it again. */
const MAX_RESULT_CHARACTERS = 30_000;

/** Every list inside a result, however deep. */
function listsIn(value: unknown): unknown[][] {
  if (!value || typeof value !== 'object') {
    return [];
  }

  const inner = Object.values(value).flatMap(listsIn);

  return Array.isArray(value) ? [value as unknown[], ...inner] : inner;
}

/**
 * Shortens the heaviest lists until the result fits, and says so, so the model can answer with
 * what it has or ask for less. Null when there is nothing left to shorten.
 */
export function fitResult(result: ToolResult, limit = MAX_RESULT_CHARACTERS): ToolResult | null {
  let size = JSON.stringify(result).length;

  if (size <= limit) {
    return result;
  }
  // Dates become text here, exactly as they would when sent.
  const copy = JSON.parse(JSON.stringify(result)) as ToolResult;

  while (size > limit) {
    const heaviest = listsIn(copy)
      .filter((list) => list.length > 1)
      // The list whose own rows add most, not one that only wraps a long list.
      .map((list) => ({ list, weight: JSON.stringify(list).length * (1 - 1 / list.length) }))
      .sort((a, b) => b.weight - a.weight)[0]?.list;

    if (!heaviest) {
      return null;
    }
    heaviest.length = Math.floor(heaviest.length / 2);
    size = JSON.stringify(copy).length;
  }

  return {
    ...copy,
    shortened:
      'Too long: some lists were cut. Say the answer is partial, or ask for fewer devices, metrics or days.',
  };
}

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
    const result = fitResult(await withLogContext({ tool: name }, () => tool.execute(rawInput, context)));

    if (!result) {
      increment('tool.result_too_large');
      throw new ToolError(
        'result_too_large',
        'Too much data for one answer. Narrow the period, devices or metrics.',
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
