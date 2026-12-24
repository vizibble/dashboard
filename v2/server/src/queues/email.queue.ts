import { Queue } from 'bullmq';

import { createRedisConnection } from '@/lib/core/redis';
import type { EmailJob } from '@/lib/email/email';

export const EMAIL_QUEUE_NAME = 'email';

export const emailQueue = new Queue<EmailJob>(EMAIL_QUEUE_NAME, {
  connection: createRedisConnection(),
  skipVersionCheck: true,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 5_000 },
    // Remove immediately on complete; keep failed for at most 1 hour (max 10 jobs)
    removeOnComplete: true,
    removeOnFail: { age: 3600, count: 10 },
  },
});

export async function enqueueEmail(job: EmailJob): Promise<void> {
  await emailQueue.add(job.type, job);
}
