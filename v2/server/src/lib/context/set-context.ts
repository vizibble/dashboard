import type { ContextChange } from '@vizibble/shared/context';

import { ApiError } from '@/lib/core/http';
import { recalculateFromJob } from '@/lib/telemetry/recalculate';
import {
  listDeviceContextKeysQuery,
  setContextQuery,
  type ContextChangeValues,
} from '@/models/context.models';
import { listOptionsQuery } from '@/models/lists.models';

type Incoming = { key: string; value: string | number | null; at: Date };

type Key = {
  id: string;
  key: string;
  label: string;
  data_type: string;
  uses_list: boolean;
  filled_by: string | null;
};

const isSet = (change: Pick<ContextChangeValues, 'valueText' | 'valueNumber'>) =>
  change.valueText !== null || change.valueNumber !== null;

/** Refuses when a required key has no value among `changes` or the ids already `held`. */
export function assertRequired(
  keys: (Key & { required: boolean })[],
  changes: ContextChangeValues[],
  held: string[] = [],
) {
  const has = (key: Key) => {
    const change = changes.find((entry) => entry.definitionId === key.id);

    return change ? isSet(change) : held.includes(key.id);
  };

  const missing = keys.filter((key) => key.required && !has(key));

  const [first] = missing;

  if (!first) {
    return;
  }
  const source = keys.find((key) => key.id === first.filled_by);

  // Its source is chosen, so the empty value is on the list entry, not on the form.
  if (source && has(source)) {
    throw new ApiError(
      400,
      `${first.label} is not set for this ${source.label.toLowerCase()}. Add it in Shifts and lists.`,
    );
  }
  throw new ApiError(400, `Fill in: ${missing.map((key) => key.label).join(', ')}.`);
}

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

type Options = Awaited<ReturnType<typeof listOptionsQuery>>;

const optionOf = (options: Options, listId: string, value: string | number | null) =>
  options.find(
    (option) =>
      option.parameter_id === listId && option.name.toLowerCase() === String(value).trim().toLowerCase(),
  );

/**
 * Adds what each chosen list entry sets on the keys it fills, unless they are sent too. A filled key can
 * be a list itself, so this follows the chain; a key is set once, so it always ends. What an entry leaves
 * empty is emptied, so the last entry's value isn't used.
 */
export function fillFrom(options: Options, keys: Key[], incoming: Incoming[]) {
  const values = [...incoming];

  // `values` grows while it is read: a filled key is looked at in turn.
  for (const [index, { key, value, at }] of values.entries()) {
    const list = keys.find((known) => known.key === key && known.uses_list);

    const option = list && optionOf(options, list.id, value);

    // An unknown name says nothing about the keys it would fill, and a person may clear only this one.
    if (!list || (!option && !(value === null && index >= incoming.length))) {
      continue;
    }
    for (const filled of keys) {
      if (filled.filled_by === list.id && !values.some((sent) => sent.key === filled.key)) {
        values.push({
          key: filled.key,
          value: option?.values.find((entry) => entry.key === filled.key)?.value ?? null,
          at,
        });
      }
    }
  }

  return values;
}

export async function withFilled(organisationId: string, keys: Key[], incoming: Incoming[]) {
  return keys.some((key) => key.filled_by) && incoming.length > 0
    ? fillFrom(await listOptionsQuery(organisationId), keys, incoming)
    : incoming;
}

/**
 * Gives values of list keys the list's spelling, so "ravi" and "Ravi" are one operator. A name that
 * isn't on the list is refused when `strict`; what a device sends is kept as sent, never lost.
 */
export async function matchLists<T extends { key: string; value: string | number | null }>(
  organisationId: string,
  keys: Key[],
  incoming: T[],
  strict: boolean,
): Promise<T[]> {
  const listed = new Map(keys.filter((key) => key.uses_list).map((key) => [key.key, key]));

  if (!incoming.some(({ key, value }) => value !== null && listed.has(key))) {
    return incoming;
  }
  const options = await listOptionsQuery(organisationId);

  return incoming.map((entry) => {
    const list = listed.get(entry.key);

    if (!list || entry.value === null) {
      return entry;
    }
    const name = String(entry.value).trim();

    const option = optionOf(options, list.id, name);

    if (!option && strict) {
      throw new ApiError(400, `"${name}" is not in the ${list.label.toLowerCase()} list.`);
    }

    return { ...entry, value: option?.name ?? name };
  });
}

/**
 * What a person entered on a form as changes, with what the chosen list entries fill in. A key the form
 * doesn't have is refused, and so is a name not on its list unless `strict` is off.
 */
export async function enteredChanges(
  organisationId: string,
  deviceId: string,
  keys: Key[],
  incoming: Incoming[],
  strict = true,
) {
  const { changes, skipped } = resolveContextChanges(
    deviceId,
    keys,
    await withFilled(organisationId, keys, await matchLists(organisationId, keys, incoming, strict)),
  );

  if (skipped.length > 0) {
    throw new ApiError(400, `Not asked for on this device: ${skipped.join(', ')}.`);
  }

  return changes;
}

/**
 * Sets context keys on one device. A person gets all or nothing; a device keeps its good keys, like
 * its readings.
 */
export async function setDeviceContext(
  device: { id: string; organizationId: string; templateId: string },
  incoming: Incoming[],
  by: { source: 'device' | 'user'; userId: string | null },
) {
  const keys = await listDeviceContextKeysQuery(device.templateId);

  const named = await matchLists(device.organizationId, keys, incoming, by.source === 'user');

  // Per moment: a device's offline backlog can hold several item changes, each filling its own values.
  const moments = [...Map.groupBy(named, (value) => value.at.getTime()).values()];

  const values = (
    await Promise.all(moments.map((moment) => withFilled(device.organizationId, keys, moment)))
  ).flat();

  const { changes, skipped } = resolveContextChanges(device.id, keys, values);

  if ((skipped.length > 0 && by.source === 'user') || changes.length === 0) {
    return { stored: 0, skipped };
  }
  const stored = await setContextQuery(
    { organisationId: device.organizationId, source: by.source, setBy: by.userId },
    changes,
  );

  if (stored > 0) {
    await recalculateFromJob(
      device,
      changes.map((change) => change.at),
    );
  }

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
