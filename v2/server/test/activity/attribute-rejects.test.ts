import { describe, expect, test } from 'bun:test';

import { attributeRejects } from '../../src/lib/activity/attribute-rejects';

const operators = (...names: string[]) => names.map((value) => ({ key: 'operator', value }));

describe('attributeRejects', () => {
  test('one operator takes all; a shared job only when nobody is named', () => {
    const result = attributeRejects(
      [
        {
          share: 1,
          context: operators('Ramesh'),
          machineTotal: 3,
          entries: [{ quantity: 2, reason: 'Burr', operator: null }],
        },
        {
          share: 1,
          context: operators('Ramesh', 'Suresh'),
          machineTotal: 4,
          entries: [{ quantity: 1, reason: null, operator: 'Suresh' }],
        },
      ],
      ['operator'],
    );

    expect(result.total).toBe(10);
    expect(Object.fromEntries(result.byValue.get('operator') ?? [])).toEqual({
      Ramesh: 5,
      'Shared job': 4,
      Suresh: 1,
    });
  });

  test('a job partly in the range gives that part', () => {
    const jobs = [{ share: 0.1, context: [], machineTotal: 50, entries: [] }];

    expect(attributeRejects(jobs, []).total).toBe(5);
  });

  test('no rejects is null, not zero', () => {
    expect(
      attributeRejects([{ share: 1, context: [], machineTotal: null, entries: [] }], []).total,
    ).toBeNull();
  });
});
