import { expect, test } from 'bun:test';

import { localiseTimes, readableTimes } from '@/lib/whatsapp/local-time';

test('tool results and approval text show the organisation local time', () => {
  expect(localiseTimes({ at: '2026-01-01T20:00:00.000Z', n: 1 }, 'Asia/Kolkata')).toEqual({
    at: '2026-01-02T01:30+05:30',
    n: 1,
  });
  expect(localiseTimes(null, 'Asia/Kolkata')).toBeNull();
  expect(readableTimes('from 2026-01-01T14:00:00+05:30', 'Asia/Kolkata')).toContain('2:00');
});
