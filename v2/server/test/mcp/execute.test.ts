import { describe, expect, test } from 'bun:test';
import { z } from 'zod';

import { resetStats, statsSnapshot } from '@/mcp/core/stats';
import { defineTool } from '@/mcp/server/define-tool';
import { executeTool } from '@/mcp/server/execute';

const context = {
  channel: 'mcp' as const,
  userId: 'user-1',
  delegation: { kind: 'mcp' as const, userId: 'user-1', clientId: 'client-1' },
  api: {} as never,
};

describe('executeTool', () => {
  test('returns structured success', async () => {
    const tool = defineTool({
      name: 'success',
      title: 'Success',
      description: 'Success test',
      input: z.object({}).strict(),
      run: async () => ({ ok: true }),
    });
    const outcome = await executeTool(new Map([[tool.name, tool]]), 'success', {}, context);

    expect(outcome).toEqual({ ok: true, result: { ok: true } });
  });

  test('maps unknown tools to invalid_input', async () => {
    const outcome = await executeTool(new Map(), 'missing', {}, context);

    expect(outcome).toMatchObject({
      ok: false,
      error: { code: 'invalid_input' },
    });
  });

  test('records result-size failures', async () => {
    resetStats();
    const tool = defineTool({
      name: 'large',
      title: 'Large',
      description: 'Large test',
      input: z.object({}).strict(),
      run: async () => ({ data: 'x'.repeat(60_001) }),
    });

    const outcome = await executeTool(new Map([[tool.name, tool]]), 'large', {}, context);

    expect(outcome).toMatchObject({
      ok: false,
      error: { code: 'result_too_large' },
    });
    expect(statsSnapshot().counters['tool.result_too_large']).toBe(1);
  });
});
