const DEFAULT_MESSAGE = 'Something went wrong. Please try again.';

/** An error whose message was written for people and is safe to show as is. */
export class UserMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserMessageError';
  }
}

const MESSAGE_BY_STATUS: Record<number, string> = {
  400: 'Check the details and try again.',
  401: 'Please sign in again.',
  403: "You don't have permission to do this.",
  404: "We couldn't find that. It may have been removed.",
  409: 'That conflicts with something that already exists.',
  422: 'Check the details and try again.',
  429: 'Too many attempts. Try again in a moment.',
};

/** Words and shapes that mean a message was written for developers, not for people. */
const TECHNICAL =
  /["`]|_\w|\bx-|\b(?:header|cursor|delegation|credential|schema|constraint|payload|token|undefined|null|internal|json|record|authentication|status \d{3}|metric definition)\b/i;

function isPlain(message: string): boolean {
  return message.length >= 3 && message.length <= 160 && /^[A-Z]/.test(message) && !TECHNICAL.test(message);
}

/**
 * Turns a server or auth message into one that is safe to show. Plain sentences pass through;
 * server faults and anything that reads like a code or a stack of jargon become a standard line.
 */
export function friendlyMessage(
  raw: string | undefined,
  status: number | undefined,
  fallback = DEFAULT_MESSAGE,
) {
  if (status !== undefined && status >= 500) {
    return fallback;
  }

  const message = raw?.trim();

  if (message && isPlain(message)) {
    return message;
  }

  return (status !== undefined && MESSAGE_BY_STATUS[status]) || fallback;
}

/**
 * The message to show for anything thrown by a request or handler. Only errors written for people
 * pass through; everything else (a JavaScript error, a failed parse) shows the fallback.
 */
export function getErrorMessage(cause: unknown, fallback = DEFAULT_MESSAGE): string {
  if (cause instanceof UserMessageError && cause.message) {
    return cause.message;
  }

  return fallback;
}
