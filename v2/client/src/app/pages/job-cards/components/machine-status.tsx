import type { DeviceState } from '@vizibble/shared/activity';

/** Like an andon light: `solid` for the panel's head, `dot` for the list. */
export const MACHINE_STATES = {
  running: { label: 'Running', solid: 'bg-emerald-600 text-white', dot: 'bg-emerald-500' },
  idle: { label: 'Stopped', solid: 'bg-amber-400 text-amber-950', dot: 'bg-amber-500' },
  off: { label: 'Off', solid: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground/50' },
} as const satisfies Record<DeviceState, { label: string; solid: string; dot: string }>;

export const NO_STATE = { label: 'No signal', solid: 'bg-muted text-muted-foreground', dot: 'bg-border' };
