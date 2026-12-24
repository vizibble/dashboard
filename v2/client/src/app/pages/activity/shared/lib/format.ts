import type { DeviceState } from '@vizibble/shared/activity';

/** "6h 05m", "14m". */
export function formatDuration(seconds: number) {
  const minutes = Math.round(seconds / 60);

  const hours = Math.floor(minutes / 60);

  return hours > 0 ? `${hours}h ${String(minutes % 60).padStart(2, '0')}m` : `${minutes}m`;
}

export const formatPercent = (value: number | null) => (value === null ? '—' : `${Math.round(value * 100)}%`);

/** "1,240 pcs"; whole numbers unless the quantity really has a fraction. */
export function formatQty(value: number | null, unit?: string | null) {
  if (value === null) {
    return '—';
  }

  return `${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ''}`;
}

export const STATE_LABELS: Record<DeviceState, string> = { running: 'Running', idle: 'Idle', off: 'Off' };

export const STATE_COLORS: Record<DeviceState, string> = {
  running: 'bg-emerald-500',
  idle: 'bg-amber-400',
  off: 'bg-rose-500',
};
