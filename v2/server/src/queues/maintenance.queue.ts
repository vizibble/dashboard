import { Queue } from 'bullmq';

import { createRedisConnection } from '@/lib/config/ai-config';

export const AI_MAINTENANCE_QUEUE_NAME = 'ai-maintenance';

let queue: Queue | undefined;

export function maintenanceQueue() {
  queue ??= new Queue(AI_MAINTENANCE_QUEUE_NAME, {
    connection: createRedisConnection(),
    skipVersionCheck: true,
    defaultJobOptions: { removeOnComplete: true, removeOnFail: { age: 3600, count: 5 } },
  });

  return queue;
}

/** One repeating job for the whole cluster, however many workers are running. */
export async function scheduleMaintenance() {
  await maintenanceQueue().upsertJobScheduler('purge-hourly', { every: 60 * 60_000 }, { name: 'purge' });
}
