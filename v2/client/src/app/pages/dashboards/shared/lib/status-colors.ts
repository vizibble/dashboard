export const GREEN = '#10b981';

export const AMBER = '#fbbf24';

export const RED = '#f43f5e';

/** States with an obvious meaning get the same colour everywhere: green good, amber waiting, red stopped. */
const MEANING: Record<string, string> = {
  running: GREEN,
  run: GREEN,
  on: GREEN,
  ok: GREEN,
  active: GREEN,
  online: GREEN,
  idle: AMBER,
  standby: AMBER,
  waiting: AMBER,
  paused: AMBER,
  warning: AMBER,
  off: RED,
  stopped: RED,
  stop: RED,
  down: RED,
  fault: RED,
  error: RED,
  alarm: RED,
  offline: RED,
};

/** The colour a state's name implies, or undefined when it has no obvious meaning. */
export function stateColor(value: string | number | boolean | null) {
  if (typeof value === 'boolean') {
    return value ? GREEN : RED;
  }

  return MEANING[String(value).trim().toLowerCase()];
}
