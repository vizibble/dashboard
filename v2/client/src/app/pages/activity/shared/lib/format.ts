import type { DeviceState } from '@vizibble/shared/activity';

export { formatDuration, formatPercent, formatQty, STATE_LABELS } from '@vizibble/shared/format';

export const STATE_COLORS: Record<DeviceState, string> = {
  running: 'bg-emerald-500',
  idle: 'bg-amber-400',
  off: 'bg-rose-500',
};
