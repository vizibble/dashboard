/**
 * Picks the model and turn limit for one message, using only things that hold in any language:
 * how long the message is. A short message is almost always a quick lookup or a short follow-up;
 * anything longer, or any chat already waiting on a change, gets the main model.
 *
 * Every tool stays available either way (writes still need the user's approval), so a short
 * message in any language can still do anything a long one can.
 */

export type Route = {
  tier: 'simple' | 'complex';
  maxTurns: number;
};

const SIMPLE_MAX_CHARS = 60;

export function classify(message: string): Route {
  const simple = message.trim().length <= SIMPLE_MAX_CHARS;

  return { tier: simple ? 'simple' : 'complex', maxTurns: simple ? 10 : 24 };
}
