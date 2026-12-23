import type { Activity } from '@vizibble/shared/activity';
import type { JobCard } from '@vizibble/shared/job-cards';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchActivitySince } from '@/app/pages/activity/shared/hooks/use-activity-queries';
import { useFetchDeviceContext } from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { rejectedTotal } from '@/app/pages/job-cards/shared/lib/job';

/** A job open this long was probably forgotten. */
const LONG_JOB_MS = 24 * 60 * 60_000;

/** "14 min", "3 h 5 min". */
function duration(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60_000));

  const hours = Math.floor(minutes / 60);

  if (hours === 0) {
    return `${minutes} min`;
  }

  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}

/** What one machine is doing now, for its row and its panel. */
export function useMachine(deviceId: string, job: JobCard | undefined, activity: Activity | undefined) {
  const { organisation } = useOrganisationContext();

  const { data: sinceStart } = useFetchActivitySince(organisation.id, deviceId, job?.started_at);

  const { data: context, dataUpdatedAt } = useFetchDeviceContext(organisation.id, deviceId);

  // Values now, whether a person or the machine's own HMI set them.
  const details = (context?.current ?? []).filter((detail) => detail.value !== null);

  const valueOf = (key: string) => details.find((detail) => detail.key === key)?.value;

  const period = activity?.has_rule ? activity.periods.at(-1) : undefined;

  const target = Number(valueOf('target') ?? 0);

  const made = job && sinceStart?.made != null ? Math.floor(sinceStart.made) : null;

  return {
    details,
    /** Every job detail of the template, set or not. */
    fields: context?.current ?? [],
    item: valueOf('item'),
    operator: valueOf('operator'),
    state: period?.state,
    stateFor: period && activity ? duration(activity.to.getTime() - period.from.getTime()) : undefined,
    unexplained: activity?.stops.findLast((stop) => !stop.stop),
    target,
    made,
    // Unknown until the output is known; guessing zero made would carry over the full target.
    remaining: target > 0 && made !== null ? Math.max(0, target - made) : null,
    rejected: job ? rejectedTotal(job) : 0,
    forgotten: job ? dataUpdatedAt - job.started_at.getTime() > LONG_JOB_MS : false,
  };
}
