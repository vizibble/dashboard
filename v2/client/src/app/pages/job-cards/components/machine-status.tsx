import type { DeviceState } from '@vizibble/shared/activity';

/** Like an andon light: `solid` for the panel's head, `tone` for the list's pill. */
export const MACHINE_STATES = {
  running: { label: 'Running', solid: 'bg-emerald-600 text-white', tone: 'green' },
  idle: { label: 'Stopped', solid: 'bg-amber-400 text-amber-950', tone: 'orange' },
  off: { label: 'Off', solid: 'bg-muted text-muted-foreground', tone: 'gray' },
} as const satisfies Record<DeviceState, { label: string; solid: string; tone: string }>;

export const NO_STATE = {
  label: 'No signal',
  solid: 'bg-muted text-muted-foreground',
  tone: 'gray',
} as const;
