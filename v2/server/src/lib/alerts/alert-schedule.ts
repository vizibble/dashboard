import type { AlertJob } from '@/lib/email/email';
import { emailQueue } from '@/queues/email.queue';

const SWEEP_SCHEDULER_ID = 'alerts-sweep';

const JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 15_000 },
  removeOnComplete: { count: 1000 },
  removeOnFail: { age: 7 * 24 * 60 * 60 },
};

/**
 * One job a minute looks for hourly, daily and weekly alerts whose period just finished. Each
 * period is checked once however often this runs, so a minute keeps every alert within a minute
 * of its period ending. BullMQ runs one sweep per minute however many workers there are.
 */
export async function ensureAlertSweep() {
  const job: AlertJob = { type: 'alert-sweep' };

  await emailQueue.upsertJobScheduler(
    SWEEP_SCHEDULER_ID,
    { pattern: '* * * * *' },
    { name: 'alert-sweep', data: job, opts: { ...JOB_OPTIONS, attempts: 1 } },
  );
}

/**
 * Asks for the organisation's instant alerts to be checked after new readings. Readings often
 * arrive in bursts, so requests within a second share one check, which runs a second later
 * and reads the newest values; nothing that arrives after that window is missed.
 */
export async function enqueueInstantAlertCheck(organisationId: string) {
  const job: AlertJob = { type: 'alert-instant', organisationId };

  await emailQueue.add('alert-instant', job, {
    ...JOB_OPTIONS,
    attempts: 2,
    delay: 1_000,
    deduplication: { id: `alert-instant-${organisationId}`, ttl: 1_000 },
  });
}

/** One email per check and kind. The job id makes enqueueing the same events twice harmless. */
export async function enqueueAlertNotification(job: Extract<AlertJob, { type: 'alert-notify' }>) {
  const [first] = job.eventIds;

  if (!first) {
    return;
  }
  await emailQueue.add('alert-notify', job, { ...JOB_OPTIONS, attempts: 5, jobId: `alert-notify-${first}` });
}
