import { describe, expect, test } from 'bun:test';
import { z } from 'zod';

import { resetStats, statsSnapshot } from '@/mcp/core/stats';
import { defineTool } from '@/mcp/server/define-tool';
import { executeTool, fitResult } from '@/mcp/server/execute';

const context = {
  channel: 'mcp' as const,
  userId: 'user-1',
  delegation: { kind: 'mcp' as const, userId: 'user-1', clientId: 'client-1' },
  api: {} as never,
};

describe('fitResult', () => {
  test('leaves small results alone', () => {
    const result = { rows: [1, 2, 3] };
    expect(fitResult(result, 100)).toBe(result);
  });

  test('cuts the heaviest list, keeps the rest and says so', () => {
    const rows = Array.from({ length: 500 }, (_, i) => ({ i, text: 'reading' }));
    const fitted = fitResult({ range: 'today', small: [1, 2], wrap: [{ rows }] }, 3000);
    expect(fitted).toMatchObject({ range: 'today', small: [1, 2], shortened: expect.any(String) });
    expect(rows.length).toBe(500);
    expect(JSON.stringify(fitted).length).toBeLessThan(3300);
  });
});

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
