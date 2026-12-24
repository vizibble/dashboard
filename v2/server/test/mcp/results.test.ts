import { describe, expect, test } from 'bun:test';

import { ToolError } from '@/mcp/core/errors';
import { boundedList, timeRange } from '@/mcp/server/results';

describe('MCP result helpers', () => {
  test('boundedList reports truncation', () => {
    expect(boundedList(['a', 'b', 'c'], 2)).toEqual({
      items: ['a', 'b'],
      returned: 2,
      total: 3,
      truncated: true,
    });
  });

  test('timeRange requires a complete custom range', () => {
    expect(() => timeRange({ from: '2026-01-01T00:00:00Z' })).toThrow(ToolError);
  });

  test('timeRange rejects overlapping period and custom values', () => {
    expect(() =>
      timeRange({
        period: '24h',
        from: '2026-01-01T00:00:00Z',
        to: '2026-01-02T00:00:00Z',
      }),
    ).toThrow(ToolError);
  });

  test('timeRange accepts a custom range', () => {
    expect(
      timeRange({
        from: '2026-01-01T00:00:00Z',
        to: '2026-01-02T00:00:00Z',
      }),
    ).toEqual({
      time_range: 'custom',
      time_from: '2026-01-01T00:00:00.000Z',
      time_to: '2026-01-02T00:00:00.000Z',
    });
  });
});
