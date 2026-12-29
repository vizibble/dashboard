import { describe, expect, test } from 'bun:test';

import { modules } from '@/mcp/modules';
import { EVERYDAY_TOOLS, findTools, refusal, searchTools } from '@/mcp/server/gateway';

const tools = modules.flatMap((module) => module.tools);

const best = (query: string) => searchTools(tools, query).map((tool) => tool.name);

describe('gateway', () => {
  test('every everyday tool exists, only reads, and names are unique', () => {
    for (const name of EVERYDAY_TOOLS) {
      expect(refusal(tools, name, 'read')).toBeNull();
    }
    expect(new Set(tools.map((t) => t.name)).size).toBe(tools.length);
  });

  test('run_lookup never runs a change', () => {
    expect(refusal(tools, 'delete_device', 'read')).toContain('run_change');
    expect(refusal(tools, 'list_devices', 'write')).toContain('run_lookup');
    expect(refusal(tools, 'nope', 'read')).toContain('no tool');
    expect(
      refusal(
        tools.filter((t) => t.access === 'read'),
        'delete_device',
        'write',
      ),
    ).toContain('no tool');
  });

  test.each([
    ['delete a device', 'delete_device'],
    ['rename location', 'update_location'],
    ['add operator name to list', 'save_list_entry'],
    ['change shifts and time zone', 'update_organisation_settings'],
    ['anything abnormal or unusual', 'find_unusual'],
    ['compare shifts', 'compare_performance'],
    ['energy per piece', 'relate_metrics'],
    ['copy a report', 'duplicate_report'],
    ['create alert', 'create_alert'],
    ['make a dashboard with charts', 'create_dashboard'],
    ['add chart to dashboard', 'add_dashboard_widget'],
    ['change chart colour', 'update_dashboard_widget'],
    ['email me a report every morning', 'create_report'],
    ['change alert limit', 'update_alert'],
    ['wrong stop reason, change it', 'update_stop'],
  ])('finds the tool for "%s"', (query, name) => {
    expect(best(query)).toContain(name);
  });

  test('returns inputs for a match and only names otherwise', () => {
    const found = findTools(tools, { names: ['delete_device'] });
    expect(found).toMatchObject({ tools: [{ name: 'delete_device', run_with: 'run_change' }] });
    expect(findTools(tools, {})).toHaveProperty('changes');
    expect(JSON.stringify(found)).not.toContain('"pattern"');
  });
});
