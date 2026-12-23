import { expect, test } from 'bun:test';

import { checkOutput } from '@/lib/whatsapp/guardrails';

test('internal names are tidied but emails and links keep their underscores', () => {
  expect(checkOutput('I ran list_devices for ravi_kumar@acme.com, see https://x.com/a_b_c')).toBe(
    'I ran list devices for ravi_kumar@acme.com, see https://x.com/a_b_c',
  );
});
