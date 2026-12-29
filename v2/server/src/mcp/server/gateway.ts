import { z } from 'zod';

import type { Tool } from '@/mcp/server/define-tool';

/**
 * What AI apps (Claude, ChatGPT) are shown. Listing every tool costs about 20,000 tokens in each
 * conversation, so they get the everyday ones and look up the rest. Lookups and changes stay two
 * separate tools, so an app can allow the first freely and still ask before the second.
 */
export const EVERYDAY_TOOLS: ReadonlySet<string> = new Set([
  'list_organizations',
  'find_anything',
  'list_device_metrics',
  'get_latest_readings',
  'query_metrics',
  'get_activity',
  'get_skill',
]);

const MAX_MATCHES = 5;

/**
 * The input schema without what only the server needs: long patterns repeated by `format`, and
 * defaults of integers.
 */
function slimSchema(tool: Tool) {
  const schema = JSON.parse(
    JSON.stringify(
      z.toJSONSchema(tool.input, { io: 'input' }),
      function (this: { format?: unknown }, key, value: unknown) {
        const noise =
          key === '$schema' ||
          (key === 'pattern' && this.format) ||
          value === Number.MAX_SAFE_INTEGER ||
          value === Number.MIN_SAFE_INTEGER;

        return noise ? undefined : value;
      },
    ),
  ) as Record<string, unknown>;

  return schema;
}

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2)
    // Enough to match "stops" with "stop" and "deleted" with "delete".
    .map((word) => word.replace(/(ies|es|s|ed|ing|e|y)$/, ''));

/** Best matches first; a word in the name counts for more than one in the description. */
export function searchTools(tools: readonly Tool[], query: string) {
  const wanted = new Set(wordsOf(query));

  return tools
    .map((tool) => {
      const name = new Set(wordsOf(`${tool.name} ${tool.title}`));

      const description = new Set(wordsOf(tool.description));

      let score = 0;

      for (const word of wanted) {
        if (name.has(word)) {
          score += 3;
        } else if (description.has(word)) {
          score += 1;
        }
      }

      return { tool, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_MATCHES)
    .map(({ tool }) => tool);
}

export const findToolsInput = z
  .object({
    query: z.string().trim().max(200).optional().describe("e.g. 'delete device', 'compare shifts'."),
    names: z.array(z.string().max(100)).max(8).optional().describe('Exact names, when known.'),
  })
  .strict();

/** Matching tools with their inputs; just the names when nothing is asked for or nothing matches. */
export function findTools(tools: readonly Tool[], input: z.infer<typeof findToolsInput>) {
  const found = tools
    .filter((tool) => input.names?.includes(tool.name))
    .concat(searchTools(tools, input.query ?? ''));

  if (found.length === 0) {
    const namesOf = (access: Tool['access']) => tools.filter((t) => t.access === access).map((t) => t.name);

    return {
      note: 'Ask again with `names` to get their inputs.',
      lookups: namesOf('read'),
      changes: namesOf('write'),
    };
  }

  return {
    tools: [...new Set(found)].map((tool) => ({
      name: tool.name,
      run_with: tool.access === 'read' ? 'run_lookup' : 'run_change',
      description: tool.description,
      input: slimSchema(tool),
    })),
  };
}

export const runInput = z
  .object({
    tool: z.string().max(100).describe('Name from find_tools.'),
    input: z.record(z.string(), z.unknown()).default({}).describe("The tool's own inputs."),
  })
  .strict();

/** Why this tool can't be run through this entry point, or null when it can. */
export function refusal(tools: readonly Tool[], name: string, access: Tool['access']) {
  const tool = tools.find((t) => t.name === name);

  if (!tool) {
    return `There is no tool "${name}" on this connection. Search with find_tools.`;
  }
  if (tool.access !== access) {
    return access === 'read'
      ? `"${name}" changes data. Confirm with the user, then use run_change.`
      : `"${name}" only reads. Use run_lookup.`;
  }

  return null;
}
