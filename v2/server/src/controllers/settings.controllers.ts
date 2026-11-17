import type { Request, Response } from 'express';

import { can } from '@/lib/auth/permissions';
import { body, parse, sendData, textParam } from '@/lib/core/http';
import { resyncOrganisationReportSchedules } from '@/lib/reports/report-schedule';
import { findSettingsQuery, updateSettingsQuery } from '@/models/settings.models';
import { organisationSettingsSchema, updateOrganisationSettingsSchema } from '@vizibble/shared/settings';

function organisationParam(req: Request) {
  return textParam(req.params.organisationId, 'organisation id');
}

async function presentSettings(req: Request, organisationId: string) {
  return {
    ...(await findSettingsQuery(organisationId)),
    canEdit: can(req, { settings: ['update'] }),
  };
}

export async function getSettingsController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  return sendData(res, await presentSettings(req, organisationId), 200, organisationSettingsSchema);
}

/** PATCH: only the settings in the body change. Route guard checks settings:update. */
export async function updateSettingsController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const values = parse(updateOrganisationSettingsSchema, body(req));

  await updateSettingsQuery(organisationId, values);
  if (values.timezone !== undefined) {
    await resyncOrganisationReportSchedules(organisationId, values.timezone);
  }

  return sendData(res, await presentSettings(req, organisationId), 200, organisationSettingsSchema);
}
