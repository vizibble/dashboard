import { oeeContextKeys } from '@vizibble/shared/context';
import { type JobCard, rejectedCount } from '@vizibble/shared/job-cards';

const countFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** Counts grouped the Indian way, e.g. 1,25,000. */
export const formatCount = (value: number) => countFormatter.format(value);

export const jobValue = (job: JobCard, key: string) => job.values.find((value) => value.key === key)?.value;

export const machineRejects = (job: JobCard) => Number(jobValue(job, oeeContextKeys.rejected) ?? 0);

export const rejectedTotal = (job: JobCard) => rejectedCount(machineRejects(job), job.rejects);

/** Operators of the job, the latest last. */
export function operatorsOf(job: JobCard) {
  const names = namesDuring(job, 'operator').map((change) => String(change.value));

  return [...new Set(names.reverse())].reverse();
}

/** Every name a text detail had during the job, oldest first. */
export function namesDuring(job: JobCard, key: string) {
  return job.changes.filter((change) => change.key === key && change.value !== null);
}
