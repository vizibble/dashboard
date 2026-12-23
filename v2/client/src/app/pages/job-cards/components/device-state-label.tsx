import type { DeviceState } from '@vizibble/shared/activity';

import { STATE_LABELS } from '@/app/pages/activity/shared/lib/format';
import { Indicator } from '@/app/shared/components/layout/page-header';

/** Same colours as the timeline. */
const TONES = { running: 'green', idle: 'orange', off: 'red' } as const satisfies Record<DeviceState, string>;

/** The device's state and for how long, like an andon light. */
export function DeviceStateLabel({ state, stateFor }: { state?: DeviceState; stateFor?: string }) {
  return (
    <Indicator tone={state ? TONES[state] : 'gray'}>
      {state ? STATE_LABELS[state] : 'No signal'}
      {stateFor && <span className="font-normal tabular-nums">{stateFor}</span>}
    </Indicator>
  );
}
