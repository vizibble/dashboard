import { Worker } from 'bullmq';

import { createRedisConnection, aiEnv as env } from '@/lib/config/ai-config';
import { logger } from '@/lib/core/logger';
import { defaultDeps, handleInboundMessage } from '@/lib/whatsapp/inbound';
import { WHATSAPP_QUEUE_NAME, type InboundMessageJob } from '@/queues/whatsapp.queue';

export function startWhatsappWorker(): Worker<InboundMessageJob> {
  const deps = defaultDeps(createRedisConnection());

  const worker = new Worker<InboundMessageJob>(
    WHATSAPP_QUEUE_NAME,
    async (job) => {
      const attempts = job.opts.attempts ?? 1;

      await handleInboundMessage(job.data, deps, job.attemptsMade + 1 >= attempts);
    },
    {
      connection: createRedisConnection(),
      concurrency: env().WORKER_CONCURRENCY,
      // A stuck job is retried after this long rather than blocking forever.
      lockDuration: 120_000,
    },
  );

  // Log ids only; payloads contain phone numbers and message text.
  worker.on('completed', (job) => logger.info('WhatsApp message handled', { jobId: job.id }));
  worker.on('failed', (job, error) =>
    logger.error('WhatsApp message failed', {
      jobId: job?.id,
      attemptsMade: job?.attemptsMade,
      error: error.message,
    }),
  );

  return worker;
}
