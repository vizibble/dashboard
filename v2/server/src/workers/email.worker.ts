import { Worker } from 'bullmq';

import { runAlertJob } from '@/lib/alerts/run-alert';
import { logger } from '@/lib/core/logger';
import { createRedisConnection } from '@/lib/core/redis';
import type { EmailJob } from '@/lib/email/email';
import { deliverEmail } from '@/lib/email/email';
import { failReportRun, runReport } from '@/lib/reports/run-report';
import { EMAIL_QUEUE_NAME } from '@/queues/email.queue';

export function startEmailWorker(): Worker<EmailJob> {
  const worker = new Worker<EmailJob>(
    EMAIL_QUEUE_NAME,
    async (job) => {
      if (
        job.data.type === 'alert-sweep' ||
        job.data.type === 'alert-instant' ||
        job.data.type === 'alert-notify'
      ) {
        await runAlertJob(job.data);

        return;
      }
      if (job.data.type === 'report-run') {
        await runReport(job, job.data);

        return;
      }
      await deliverEmail(job.data);
    },
    {
      connection: createRedisConnection(),
      skipVersionCheck: true,
      concurrency: 5,
      limiter: { max: 10, duration: 1_000 },
    },
  );

  // Log job ids and types only; payloads contain addresses and tokens
  worker.on('completed', (job) => {
    logger.info('Email job sent', { job: job.name, jobId: job.id });
  });
  worker.on('failed', (job, error) => {
    logger.error('Email job failed', { job: job?.name, jobId: job?.id, attempt: job?.attemptsMade, error });
    if (job?.data.type === 'report-run' && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      void failReportRun(job, job.data, error);
    }
  });

  return worker;
}
