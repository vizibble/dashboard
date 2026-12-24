import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import { ingestTelemetryController, listTelemetryController } from '@/controllers/telemetry.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { createLimiter, ingestDeviceLimit, ingestIpLimit } from '@/middleware/rate-limit';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const telemetryRouter = Router();

// Limits sit on each route: a router-wide one would also count every route mounted after this.
const readLimit = createLimiter('telemetry-read', { windowMs: 60_000, limit: 120 });

telemetryRouter.post(routes.telemetry.ingest, ingestIpLimit, ingestDeviceLimit, ingestTelemetryController);
telemetryRouter
  .route(routes.telemetry.collection)
  .all(readLimit, requireUser, requireOrganisationMember)
  .get(requirePermission({ telemetry: ['read'] }), listTelemetryController);
