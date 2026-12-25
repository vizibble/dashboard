import { routes } from '@vizibble/shared/routes';
import { Router } from 'express';

import { removePushTokenController, savePushTokenController } from '@/controllers/push.controllers';
import { requireUser } from '@/middleware/require-user';

export const pushRouter = Router();

pushRouter
  .route(routes.push.token)
  .all(requireUser)
  .put(savePushTokenController)
  .delete(removePushTokenController);
