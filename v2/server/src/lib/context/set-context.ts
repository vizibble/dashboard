import { oeeContextKeys, type ContextChange } from '@vizibble/shared/context';

import {
  listDeviceContextKeysQuery,
  setContextQuery,
  type ContextChangeValues,
} from '@/models/context.models';
import { findItemDefaultsQuery } from '@/models/lists.models';

type Incoming = { key: string; value: string | number | null; at: Date };

type Key = { id: string; key: string; data_type: string };

/**
 * Turns incoming values into changes for one device. Keys it doesn't have and values of the
 * wrong type are returned as skipped; numbers sent as text ("12") are accepted for number keys.
 */
export function resolveContextChanges(deviceId: string, keys: Key[], incoming: Incoming[]) {
  const byKey = new Map(keys.map((key) => [key.key, key]));

  const changes: ContextChangeValues[] = [];

  const skipped: string[] = [];

  for (const { key, value, at } of incoming) {
    const definition = byKey.get(key);

    const number = typeof value === 'number' || value === null ? value : Number(value);

    if (!definition || (definition.data_type !== 'string' && number !== null && !Number.isFinite(number))) {
      skipped.push(key);
      continue;
    }
    changes.push({
      deviceId,
      definitionId: definition.id,
      at,
      valueText: definition.data_type === 'string' && value !== null ? String(value) : null,
      valueNumber: definition.data_type === 'string' ? null : number,
    });
  }

  return { changes, skipped };
}

/**
 * Adds the chosen item's ideal rate and counts per unit, unless they are sent too. An item on the
 * list without them empties them, so the last item's speed isn't used.
 */
export async function withItemDefaults(organisationId: string, keys: Key[], incoming: Incoming[]) {
  const item = incoming.find((value) => value.key === 'item');

  if (!item || typeof item.value !== 'string') {
    return incoming;
  }
  const found = await findItemDefaultsQuery(organisationId, item.value);

  const defaults = [
    { key: oeeContextKeys.idealRate, value: found?.ideal_rate },
    { key: oeeContextKeys.countsPerUnit, value: found?.counts_per_unit },
  ];

  const added: Incoming[] = [];

  for (const { key, value } of defaults) {
    const onTemplate = keys.some((known) => known.key === key);

    if (found && onTemplate && !incoming.some((sent) => sent.key === key)) {
      added.push({ key, value: value ?? null, at: item.at });
    }
  }

  return [...incoming, ...added];
}

/** Sets context keys on one device. A person gets all or nothing; a device keeps its good keys, like its readings. */
export async function setDeviceContext(
  device: { id: string; organizationId: string; templateId: string },
  incoming: Incoming[],
  by: { source: 'device' | 'user'; userId: string | null },
) {
  const keys = await listDeviceContextKeysQuery(device.templateId);

  // Per moment: a device's offline backlog can hold several item changes, each with its own defaults.
  const moments = [...Map.groupBy(incoming, (value) => value.at.getTime()).values()];

  const values = (
    await Promise.all(moments.map((moment) => withItemDefaults(device.organizationId, keys, moment)))
  ).flat();

  const { changes, skipped } = resolveContextChanges(device.id, keys, values);

  if ((skipped.length > 0 && by.source === 'user') || changes.length === 0) {
    return { stored: 0, skipped };
  }
  const stored = await setContextQuery(
    { organisationId: device.organizationId, source: by.source, setBy: by.userId },
    changes,
  );

  return { stored, skipped };
}

/** A stored change as the API returns it. */
export function toContextChange(row: {
  id: string;
  key: string;
  label: string;
  at: Date;
  value_text: string | null;
  value_number: number | null;
  source: 'device' | 'user';
  set_by: string | null;
}): ContextChange {
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    at: row.at,
    value: row.value_text ?? row.value_number,
    source: row.source,
    set_by: row.set_by,
  };
}
