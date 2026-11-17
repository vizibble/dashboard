export type ToolErrorCode =
  | 'invalid_input'
  | 'organisation_required'
  | 'not_found'
  | 'forbidden'
  | 'unauthorised'
  | 'unavailable'
  | 'result_too_large'
  | 'internal';

/** A failure the caller (a model or a person) can act on. Messages are safe to show. */
export class ToolError extends Error {
  constructor(
    readonly code: ToolErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ToolError';
  }
}
