import express, { Router } from 'express';

import {
  receiveWhatsappWebhookController,
  verifyWhatsappWebhookController,
} from '@/controllers/whatsapp.controllers';

/**
 * Meta's WhatsApp webhook. Mounted at the app root (not under /api/v2) because Meta calls an
 * address we register, and before any JSON parsing because the signature covers the raw bytes.
 */
export const whatsappRouter = Router();

whatsappRouter.get('/webhooks/whatsapp', verifyWhatsappWebhookController);
whatsappRouter.post(
  '/webhooks/whatsapp',
  express.raw({ type: 'application/json', limit: '1mb' }),
  receiveWhatsappWebhookController,
);
