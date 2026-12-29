import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { expect, test } from 'bun:test';

import { modules } from '@/mcp/modules';
import { createServerFactory } from '@/mcp/server/server';

const tools = modules.flatMap((module) => module.tools);

const calls: string[] = [];

const api = {
  me: () => Promise.resolve({ default_organisation_id: 'org', organisations: [{ id: 'org', name: 'Org' }] }),
  device: () => Promise.resolve({ name: 'Pump 1' }),
  devices: () => Promise.resolve({ devices: [], truncated: false }),
  locations: () => Promise.resolve([]),
  deleteDevice: (_d: unknown, organisationId: string, id: string) => {
    calls.push(`${organisationId}:${id}`);

    return Promise.resolve(null);
  },
};

async function connect(scopes: string[], extra: Record<string, unknown> = {}) {
  const server = createServerFactory({ tools, client: api as never })({
    authInfo: { token: 't', clientId: 'c', scopes, extra: { userId: 'u', ...extra } },
  } as never);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);

  return client;
}

const call = async (client: Client, name: string, args: Record<string, unknown>) => {
  const result = await client.callTool({ name, arguments: args });
  const [part] = result.content as { text: string }[];

  return { isError: Boolean(result.isError), body: JSON.parse(part?.text ?? 'null'), result };
};

const READ = 'vizibble:read';
const WRITE = 'vizibble:write';
const id = '3f2b8c1e-7a54-4d3e-9b61-0c8d5e2f1a77';

test('AI apps get a short list, and no way to change data without the write scope', async () => {
  const client = await connect([READ]);
  const { tools: listed } = await client.listTools();
  const names = listed.map((t) => t.name);
  expect(names).toContain('find_tools');
  expect(names).toContain('run_lookup');
  expect(names).not.toContain('run_change');
  expect(names.length).toBeLessThanOrEqual(9);
  expect(JSON.stringify(listed).length).toBeLessThan(16_000);

  const refused = await call(client, 'run_lookup', { tool: 'delete_device', input: { device_id: id } });
  expect(refused.isError).toBe(true);
  expect((await call(client, 'find_tools', { query: 'delete device' })).body.tools ?? []).not.toContainEqual(
    expect.objectContaining({ name: 'delete_device' }),
  );
  expect(calls).toEqual([]);
});

test('a change runs only through run_change, with its inputs checked', async () => {
  const client = await connect([READ, WRITE]);
  expect(
    (await call(client, 'run_lookup', { tool: 'delete_device', input: { device_id: id } })).isError,
  ).toBe(true);
  expect(
    (await call(client, 'run_change', { tool: 'delete_device', input: { device_id: 'Pump 1' } })).isError,
  ).toBe(true);
  expect(calls).toEqual([]);

  const done = await call(client, 'run_change', { tool: 'delete_device', input: { device_id: id } });
  expect(done.body).toEqual({ deleted: id });
  expect(done.result.structuredContent).toBeUndefined();
  expect(calls).toEqual([`org:${id}`]);
});

test('the WhatsApp assistant gets every tool and names what it changes', async () => {
  const client = await connect([READ, WRITE], { grantToken: 'g', activeOrganisationId: 'org' });
  const names = (await client.listTools()).tools.map((t) => t.name);
  expect(names.length).toBe(tools.length + 1);
  expect(names).not.toContain('run_change');

  const { body } = await call(client, 'describe_change', { tool: 'delete_device', input: { device_id: id } });
  expect(body.summary).toContain('Delete device "Pump 1"');
});
