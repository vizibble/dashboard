import type { Worker } from 'bullmq';

import { startAlertSweep } from '@/lib/alerts/run-alert';
import { env } from '@/lib/config/env';
import { logger } from '@/lib/core/logger';
import { syncReportSchedules } from '@/lib/reports/run-report';
import { startEmailWorker } from '@/workers/email.worker';

const workers: Worker[] = [startEmailWorker()];

// WhatsApp assistant and its data-retention job: only when usable, and never in the way of
// the email worker. The assistant's libraries are loaded only here.
if (env.AI_INTEGRATIONS.enabled) {
  const { scheduleMaintenance } = await import('@/queues/maintenance.queue');

  const { startMaintenanceWorker } = await import('@/workers/maintenance.worker');

  workers.push(startMaintenanceWorker());
  await scheduleMaintenance();
  if (env.AI_INTEGRATIONS.whatsapp.enabled) {
    const { startWhatsappWorker } = await import('@/workers/whatsapp.worker');

    workers.push(startWhatsappWorker());
    logger.info('WhatsApp assistant worker started');
  }
}
logger.info('Email worker started');

await Promise.all([syncReportSchedules(), startAlertSweep()]);

async function shutdown() {
  await Promise.all(workers.map((worker) => worker.close()));
  process.exit(0);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
