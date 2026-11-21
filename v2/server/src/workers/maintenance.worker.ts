import { Worker } from 'bullmq';

import { createRedisConnection } from '@/lib/config/ai-config';
import { logger } from '@/lib/core/logger';
import { purgeExpiredQuery } from '@/models/whatsapp.models';
import { emailQueue } from '@/queues/email.queue';
import { AI_MAINTENANCE_QUEUE_NAME, maintenanceQueue } from '@/queues/maintenance.queue';
import { whatsappQueue } from '@/queues/whatsapp.queue';

/** How long each kind of record is kept. Chat text is not here: it lives in Redis with a TTL. */
export const RETENTION = {
  webhookEventDays: 7,
  toolCallDays: 90,
};

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

export function purgeExpired() {
  return purgeExpiredQuery({
    webhookEventBefore: daysAgo(RETENTION.webhookEventDays),
    toolCallBefore: daysAgo(RETENTION.toolCallDays),
  });
}

/** Cleans old completed and failed BullMQ jobs from Redis so memory remains bounded. */
async function purgeRedisQueues() {
  try {
    const queues = [emailQueue, maintenanceQueue(), whatsappQueue()];

    for (const q of queues) {
      // Aggressively clean any completed and failed jobs older than 15 minutes
      await q.clean(15 * 60 * 1000, 50, 'completed');
      await q.clean(60 * 60 * 1000, 20, 'failed');
    }
  } catch (error) {
    logger.warn('Failed to clean Redis queues during maintenance', {
      error: (error as Error).message,
    });
  }
}

export function startMaintenanceWorker() {
  const worker = new Worker(
    AI_MAINTENANCE_QUEUE_NAME,
    async () => {
      const removed = await purgeExpired();

      await purgeRedisQueues();
      logger.info('AI data retention and Redis queue purge applied', removed);
    },
    { connection: createRedisConnection(), skipVersionCheck: true, concurrency: 1 },
  );

  worker.on('failed', (_job, error) => logger.error('AI data retention failed', { error: error.message }));

  return worker;
}
