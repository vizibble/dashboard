import { describe, expect, test } from 'bun:test';
import { z } from 'zod';

import { toolCatalog } from '@/mcp/server/catalog';
import { defineTool } from '@/mcp/server/define-tool';

describe('toolCatalog', () => {
  test('describes read and destructive write tools', () => {
    const tools = [
      defineTool({
        name: 'list_items',
        title: 'List items',
        description: 'Lists items',
        input: z.object({}).strict(),
        run: async () => ({}),
      }),
      defineTool({
        name: 'delete_item',
        title: 'Delete item',
        description: 'Deletes an item',
        access: 'write',
        input: z.object({ id: z.string() }).strict(),
        run: async () => ({}),
      }),
    ];

    expect(toolCatalog(tools)).toEqual([
      {
        name: 'list_items',
        title: 'List items',
        access: 'read',
        destructive: false,
        idempotent: true,
      },
      {
        name: 'delete_item',
        title: 'Delete item',
        access: 'write',
        destructive: true,
        idempotent: false,
      },
    ]);
  });
});
