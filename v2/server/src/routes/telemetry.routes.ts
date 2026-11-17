import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

import { ingestTelemetryController, listTelemetryController } from '@/controllers/telemetry.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const telemetryRouter = Router();

telemetryRouter.use(
  rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  }),
);

telemetryRouter.post(routes.telemetry.ingest, ingestTelemetryController);
telemetryRouter
  .route(routes.telemetry.collection)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ telemetry: ['read'] }), listTelemetryController);
