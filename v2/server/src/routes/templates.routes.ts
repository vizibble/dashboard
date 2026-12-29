import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import {
  createParameterController,
  createTemplateController,
  createUnitController,
  deleteTemplateController,
  getTemplateController,
  listParametersController,
  listTemplatesController,
  replaceTemplateParametersController,
  updateParameterController,
  updateTemplateController,
} from '@/controllers/templates.controllers';
import { requirePermission } from '@/lib/auth/permissions';
import { requireOrganisationMember } from '@/middleware/require-organisation-member';
import { requireUser } from '@/middleware/require-user';

export const templatesRouter = Router();

templatesRouter
  .route(routes.templates.collection)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ template: ['read'] }), listTemplatesController)
  .post(requirePermission({ template: ['create'] }), createTemplateController);

templatesRouter
  .route(routes.templates.item)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ template: ['read'] }), getTemplateController)
  .patch(requirePermission({ template: ['update'] }), updateTemplateController)
  .delete(requirePermission({ template: ['delete'] }), deleteTemplateController);

templatesRouter
  .route(routes.templates.parameters)
  .all(requireUser, requireOrganisationMember)
  .put(requirePermission({ template: ['update'] }), replaceTemplateParametersController);

templatesRouter
  .route(routes.parameters.collection)
  .all(requireUser, requireOrganisationMember)
  .get(requirePermission({ template: ['read'] }), listParametersController)
  .post(requirePermission({ template: ['create'] }), createParameterController);

templatesRouter
  .route(routes.parameters.units)
  .all(requireUser, requireOrganisationMember)
  .post(requirePermission({ template: ['create'] }), createUnitController);

templatesRouter
  .route(routes.parameters.item)
  .all(requireUser, requireOrganisationMember)
  .patch(requirePermission({ template: ['update'] }), updateParameterController);
