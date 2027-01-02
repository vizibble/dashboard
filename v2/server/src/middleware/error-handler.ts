import { ApiError } from '@/lib/core/http';
import { logger } from '@/lib/core/logger';
import type { ErrorRequestHandler } from 'express';

/** Plain messages for constraints a user can plainly hit. */
const constraintMessages: Record<string, string> = {
  job_runs_device_open_unique: 'This device already has a running job. End it first.',
  job_runs_device_started_unique: 'This device already has a job starting then.',
  job_runs_ends_after_start_check: 'A job must end after it starts.',
  job_runs_device_no_overlap: 'Overlaps another job on this device.',
  jobs_planned_range_check: 'A job must end after it starts.',
  devices_location_name_unique: 'A device with this name already exists at this location.',
  member_organization_user_unique: 'This person is already a member.',
  device_stops_device_no_overlap: 'A stop is already recorded in that time.',
  template_parameters_parameter_id_parameters_id_fk:
    'A template still uses this key. Remove it from those templates first.',
  device_stops_reason_same_organization_fk:
    'This reason is used on a recorded stop, so it cannot be deleted. Rename it instead.',
  device_templates_organization_name_unique: 'A template with this name already exists.',
  locations_organization_parent_name_unique: 'A location with this name already exists here.',
};

type ErrorFields = { type?: unknown; code?: unknown; constraint_name?: string };

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // Drizzle wraps database errors; the Postgres code and constraint are on the cause.
  const failure = (err ?? {}) as ErrorFields & { cause?: ErrorFields };

  const { type, code, constraint_name: constraint } = failure.cause?.code ? failure.cause : failure;

  const message = constraint ? constraintMessages[constraint] : undefined;

  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message });
  }

  if (type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request body is not valid JSON.' });
  }

  if (code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Images must be 8 MB or smaller.' });
  }

  if (message && ['23505', '23P01', '23503', '23001', '23514'].includes(String(code))) {
    return res.status(409).json({ error: message });
  }

  if (code === '23P01') {
    return res.status(409).json({ error: 'This overlaps an existing record.' });
  }

  if (code === '23505') {
    return res.status(409).json({ error: 'A record with these values already exists.' });
  }

  // Since Postgres 18 a restricted delete has its own code.
  if (code === '23503' || code === '23001') {
    return res.status(409).json({ error: 'This is still in use, so it cannot be changed or deleted.' });
  }

  if (code === '23514') {
    return res.status(400).json({ error: 'Some values are not allowed. Check them and try again.' });
  }

  if (code === '22003') {
    return res.status(400).json({ error: 'A number is too large or too small.' });
  }

  logger.error('Unhandled request error', {
    method: req.method,
    // The route pattern, not the URL: share-link tokens are part of the path.
    path: (req.route as { path?: string } | undefined)?.path ?? req.path,
    userId: req.userId,
    organisationId: req.organisationId,
    error: err as unknown,
  });
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
};
