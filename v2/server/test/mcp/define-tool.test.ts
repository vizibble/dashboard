import { describe, expect, test } from 'bun:test';
import { z } from 'zod';

import { defineTool } from '@/mcp/server/define-tool';

const context = {
  channel: 'mcp' as const,
  userId: 'user-1',
  delegation: { kind: 'mcp' as const, userId: 'user-1', clientId: 'client-1' },
  api: {} as never,
};

describe('defineTool', () => {
  test('validates inputs before running', async () => {
    let ran = false;
    const tool = defineTool({
      name: 'test',
      title: 'Test',
      description: 'Test tool',
      input: z.object({ count: z.number().int().positive() }).strict(),
      run: async (input) => {
        ran = true;
        return { count: input.count };
      },
    });

    await expect(tool.execute({ count: 2 }, context)).resolves.toEqual({ count: 2 });
    expect(ran).toBe(true);

    await expect(tool.execute({ count: -1 }, context)).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });

  test('defaults to read access', () => {
    const tool = defineTool({
      name: 'test',
      title: 'Test',
      description: 'Test tool',
      input: z.object({}).strict(),
      run: async () => ({}),
    });

    expect(tool.access).toBe('read');
  });

  test('returns a safe approval sentence', async () => {
    const tool = defineTool({
      name: 'delete_test',
      title: 'Delete test',
      description: 'Test tool',
      access: 'write',
      input: z.object({ id: z.string() }).strict(),
      describe: (input) => `Delete test ${input.id}`,
      run: async () => ({}),
    });

    await expect(tool.describeChange({ id: 'a' }, context)).resolves.toBe('Delete test a');
    await expect(tool.describeChange({}, context)).resolves.toBe('Delete test');
  });
});
