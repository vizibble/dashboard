import type { Tool } from '@/mcp/server/define-tool';

export type ToolCatalogEntry = {
  name: string;
  title: string;
  access: 'read' | 'write';
  destructive: boolean;
  idempotent: boolean;
};

export function toolCatalog(tools: readonly Tool[]): ToolCatalogEntry[] {
  return tools.map((tool) => ({
    name: tool.name,
    title: tool.title,
    access: tool.access,
    destructive: tool.access === 'write' && tool.name.startsWith('delete'),
    idempotent: tool.access !== 'write',
  }));
}
