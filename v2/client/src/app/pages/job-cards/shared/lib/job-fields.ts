import { oeeContextKeys } from '@vizibble/shared/context';

/**
 * The one place that says how the shop floor treats a built-in job detail. Every other detail a
 * template has is simply shown, asked and saved, so new ones need no code.
 */

/** A new value here means a new job. */
export const STARTS_NEW_JOB = 'item';

/** What, who, how many come first; the template's own details follow. */
const ORDER: string[] = [STARTS_NEW_JOB, 'operator', 'target'];

const rank = (key: string) => (ORDER.includes(key) ? ORDER.indexOf(key) : ORDER.length);

export const inShopFloorOrder = <T extends { key: string }>(fields: T[]) =>
  [...fields].sort((a, b) => rank(a.key) - rank(b.key));

/** Set by the item's list entry, so only typed when there is no item list. */
export const SPEED_KEYS: string[] = [oeeContextKeys.idealRate, oeeContextKeys.countsPerUnit];

/** Rejects are recorded as dated entries, never typed as a job detail. */
export const isEntered = (field: { key: string }) => field.key !== oeeContextKeys.rejected;

/** A template that has "rejected" offers rejection entry. */
export const takesRejects = (fields: { key: string }[]) => fields.some((field) => !isEntered(field));
