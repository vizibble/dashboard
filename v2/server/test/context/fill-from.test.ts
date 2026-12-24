import { describe, expect, test } from 'bun:test';

import { assertRequired, fillFrom } from '@/lib/context/set-context';

const key = (id: string, filled_by: string | null, uses_list = true) => ({
  id,
  key: id,
  label: id,
  data_type: uses_list ? 'string' : 'number',
  uses_list,
  filled_by,
});

const option = (parameter_id: string, name: string, values: Record<string, string | number> = {}) => ({
  id: `${parameter_id}-${name}`,
  parameter_id,
  name,
  values: Object.entries(values).map(([key, value]) => ({ key, value })),
});

const at = new Date();

const filled = (...args: Parameters<typeof fillFrom>) =>
  Object.fromEntries(fillFrom(...args).map(({ key, value }) => [key, value]));

describe('fillFrom', () => {
  const keys = [key('item', null), key('die', 'item'), key('heat', 'die', false)];

  const options = [
    option('item', 'Bracket', { die: 'D-1' }),
    option('item', 'Washer'),
    option('die', 'D-1', { heat: 180 }),
    option('die', 'D-2', { heat: 200 }),
  ];

  test('follows the chain from list to list', () => {
    expect(filled(options, keys, [{ key: 'item', value: 'bracket', at }])).toEqual({
      item: 'bracket',
      die: 'D-1',
      heat: 180,
    });
  });

  test('a value that is sent wins and fills the rest', () => {
    const sent = [
      { key: 'item', value: 'Bracket', at },
      { key: 'die', value: 'D-2', at },
    ];

    expect(filled(options, keys, sent)).toEqual({ item: 'Bracket', die: 'D-2', heat: 200 });
  });

  test('what an entry leaves empty is emptied down the chain, an unknown name changes nothing else', () => {
    expect(filled(options, keys, [{ key: 'item', value: 'Washer', at }])).toEqual({
      item: 'Washer',
      die: null,
      heat: null,
    });
    expect(filled(options, keys, [{ key: 'item', value: 'Other', at }])).toEqual({ item: 'Other' });
  });

  test('ends when keys fill each other', () => {
    const loop = [key('a', 'b'), key('b', 'a')];

    const entries = [option('a', 'x', { b: 'y' }), option('b', 'y', { a: 'x' })];

    expect(filled(entries, loop, [{ key: 'a', value: 'x', at }])).toEqual({ a: 'x', b: 'y' });
  });
});

describe('assertRequired', () => {
  const keys = [
    { ...key('item', null), required: false },
    { ...key('rate', 'item', false), required: true },
    { ...key('operator', null), required: true },
  ];

  const change = (definitionId: string, valueText: string | null) => ({
    deviceId: 'd',
    definitionId,
    at,
    valueText,
    valueNumber: null,
  });

  test('names every empty required key', () => {
    expect(() => assertRequired(keys, [])).toThrow('Fill in: rate, operator.');
    expect(() => assertRequired(keys, [change('operator', null)], ['operator', 'rate'])).toThrow(
      'Fill in: operator.',
    );
  });

  test('points at the list when the chosen entry leaves it empty', () => {
    expect(() =>
      assertRequired(keys, [change('item', 'Bracket'), change('rate', null), change('operator', 'Ravi')]),
    ).toThrow('rate is not set for this item');
  });

  test('accepts values already held', () => {
    expect(() => assertRequired(keys, [change('operator', 'Ravi')], ['rate'])).not.toThrow();
  });
});
