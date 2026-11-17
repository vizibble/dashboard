import { Worker } from 'bullmq';

import { createRedisConnection } from '@/lib/config/ai-config';
import { logger } from '@/lib/core/logger';
import { purgeExpiredQuery } from '@/models/whatsapp.models';
import { AI_MAINTENANCE_QUEUE_NAME } from '@/queues/maintenance.queue';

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

export function startMaintenanceWorker() {
  const worker = new Worker(
    AI_MAINTENANCE_QUEUE_NAME,
    async () => {
      const removed = await purgeExpired();

      logger.info('AI data retention applied', removed);
    },
    { connection: createRedisConnection(), skipVersionCheck: true, concurrency: 1 },
  );

  worker.on('failed', (_job, error) => logger.error('AI data retention failed', { error: error.message }));

  return worker;
}
