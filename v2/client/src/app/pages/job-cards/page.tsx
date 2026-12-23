import { ArrowLeftIcon } from '@phosphor-icons/react';
import type { JobCard } from '@vizibble/shared/job-cards';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { StopDialog } from '@/app/pages/activity/shared/components/stop-dialog';
import { useFetchActivities } from '@/app/pages/activity/shared/hooks/use-activity-queries';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { ContinueDialog } from '@/app/pages/job-cards/components/continue-dialog';
import { EndJobDialog } from '@/app/pages/job-cards/components/end-job-dialog';
import { JobCardItem } from '@/app/pages/job-cards/components/job-card-item';
import { JobDialog } from '@/app/pages/job-cards/components/job-dialog';
import { type MachineAction, MachinePanel } from '@/app/pages/job-cards/components/machine-panel';
import { MachineRow } from '@/app/pages/job-cards/components/machine-row';
import { RejectDialog } from '@/app/pages/job-cards/components/reject-dialog';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import {
  useFetchDeviceContexts,
  useFetchJobCards,
} from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { formatCount, namesDuring } from '@/app/pages/job-cards/shared/lib/job';
import { useFetchPickLists } from '@/app/pages/production-setup/shared/hooks/use-lists';
import { useFetchStopReasons } from '@/app/pages/production-setup/shared/hooks/use-stop-reason-queries';
import { SearchInput } from '@/app/shared/components/forms/search-input';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { LoadingState } from '@/app/shared/components/states/loading-state';
import { Button } from '@/app/shared/components/ui/button';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** State filters above the list; a machine with no signal counts as off. */
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'running', label: 'Running' },
  { id: 'idle', label: 'Stopped' },
  { id: 'off', label: 'Off' },
] as const;

/** The form open for a machine. */
type Open = { deviceId: string; action: MachineAction; job?: JobCard; remaining: number | null };

export function JobCardsPage() {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const [searchParams] = useSearchParams();

  const [history, setHistory] = useState(false);

  const [search, setSearch] = useState('');

  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');

  // Coming from a device's "Create job" button opens the form for that device.
  const linked = searchParams.get('deviceId');

  const [open, setOpen] = useState<Open | undefined>(
    linked ? { action: 'start', deviceId: linked, remaining: null } : undefined,
  );

  // The machine shown in the panel. On phones nothing is picked until a row is tapped.
  const [selected, setSelected] = useState(linked ?? '');

  const [continuing, setContinuing] = useState<JobCard>();

  const [rejecting, setRejecting] = useState<JobCard>();

  const devices = useFetchDevices(organisation.id);

  const cards = useFetchJobCards(organisation.id);

  const { data: reasons = [] } = useFetchStopReasons(organisation.id);

  const { data: lists } = useFetchPickLists(organisation.id);

  const { update } = useJobCardMutations(organisation.id);

  const machines = devices.data ?? [];

  const activities = useFetchActivities(
    organisation.id,
    machines.map((machine) => machine.id),
    { timeRange: 'today' },
  );

  const contexts = useFetchDeviceContexts(
    organisation.id,
    machines.map((machine) => machine.id),
  );

  const canEdit = can({ context: ['update'] });

  const all = cards.data ?? [];

  const runningOn = (deviceId: string) => all.find((card) => card.device_id === deviceId && !card.ended_at);

  const lastEndOn = (deviceId: string) =>
    all
      .flatMap((card) => (card.device_id === deviceId && card.ended_at ? [card.ended_at] : []))
      .sort((a, b) => b.getTime() - a.getTime())[0];

  const tiles = machines.map((machine, index) => {
    const activity = activities[index]?.data;

    return {
      ...machine,
      activity,
      // A template without job details (a meter, a sensor) has nothing to enter.
      hasDetails: contexts[index]?.data?.current.length !== 0,
      state: activity?.has_rule ? activity.periods.at(-1)?.state : undefined,
    };
  });

  const production = tiles.filter((tile) => tile.hasDetails || runningOn(tile.id));

  const inFilter = (id: typeof filter) =>
    production.filter((tile) => id === 'all' || (tile.state ?? 'off') === id);

  const shown = inFilter(filter).filter((tile) =>
    tile.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const free = machines.filter((machine) => !runningOn(machine.id));

  const paused = all.filter((card) => card.paused);

  const rejectReasons = [
    ...new Set(all.flatMap((card) => card.rejects.flatMap((entry) => (entry.reason ? [entry.reason] : [])))),
  ];

  const patch = (card: JobCard, values: Parameters<typeof update.mutate>[0]['values'], done: string) =>
    update.mutate(
      { id: card.id, values },
      {
        onSuccess: () => toast({ variant: 'success', title: done }),
        onError: (cause) =>
          toast({ variant: 'destructive', title: "Couldn't save", description: getErrorMessage(cause) }),
      },
    );

  const openTile = tiles.find((tile) => tile.id === open?.deviceId);

  const close = () => setOpen(undefined);

  const stop = openTile?.activity?.stops.findLast((item) => !item.stop);

  // Wide screens always show a machine.
  const current = tiles.find((tile) => tile.id === selected) ?? shown[0];

  const list = (rows: typeof tiles) => (
    <ul className="bg-card divide-y overflow-hidden rounded-lg border">
      {rows.map((tile) => (
        <MachineRow
          key={tile.id}
          deviceId={tile.id}
          deviceName={tile.name}
          job={runningOn(tile.id)}
          activity={tile.activity}
          active={tile.id === current?.id}
          chosen={tile.id === selected}
          onOpen={() => setSelected(tile.id)}
        />
      ))}
    </ul>
  );

  let content = <LoadingState label="Loading" variant="inline" />;

  if (devices.isError || cards.isError) {
    content = (
      <EmptyState
        title="Couldn't load the shop floor"
        action={
          <Button onClick={() => void Promise.all([devices.refetch(), cards.refetch()])}>Try again</Button>
        }
      />
    );
  } else if (devices.data && cards.data && !history) {
    content =
      production.length === 0 ? (
        <EmptyState
          title={tiles.length === 0 ? 'No machines yet' : 'No machines with job details'}
          action={
            <Button asChild>
              {tiles.length === 0 ? (
                <Link to="/devices">Add machine</Link>
              ) : (
                <Link to="/templates">Set up a template</Link>
              )}
            </Button>
          }
        />
      ) : (
        <div className="grid items-start gap-4 lg:h-[calc(100dvh-16rem)] lg:min-h-112 lg:grid-cols-[21rem_minmax(0,1fr)] lg:grid-rows-1">
          <div className={`flex min-h-0 flex-col gap-3 lg:h-full ${selected ? 'max-lg:hidden' : ''}`}>
            <div role="group" aria-label="Show machines" className="bg-muted grid grid-cols-4 rounded-lg p-1">
              {FILTERS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                  className="text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground focus-visible:ring-ring grid rounded-md py-1 text-xs focus-visible:ring-2 focus-visible:outline-none aria-pressed:shadow-sm"
                >
                  <span className="text-base font-semibold tabular-nums">{inFilter(id).length}</span>
                  {label}
                </button>
              ))}
            </div>
            {production.length > 6 && (
              <SearchInput
                size="compact"
                placeholder="Find a machine"
                aria-label="Find a machine"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onClear={() => setSearch('')}
                containerClassName="flex-none sm:max-w-72"
              />
            )}

            {paused.length > 0 && (
              <section aria-label="Paused jobs" className="bg-card rounded-xl border px-4 py-2">
                <h2 className="py-1 text-sm font-medium">Paused jobs</h2>
                <ul className="divide-y text-sm">
                  {paused.map((card) => (
                    <li key={card.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span>
                        {[namesDuring(card, 'item').at(-1)?.value, card.device_name]
                          .filter(Boolean)
                          .join(' on ')}
                        {card.remaining !== null && (
                          <span className="text-muted-foreground">, {formatCount(card.remaining)} left</span>
                        )}
                      </span>
                      {canEdit && (
                        <Button size="sm" variant="link" onClick={() => setContinuing(card)}>
                          Continue
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {shown.length === 0 ? (
              <EmptyState title="No machines match" />
            ) : (
              <div className="scrollbar-subtle min-h-0 lg:overflow-y-auto">{list(shown)}</div>
            )}
          </div>

          {current && (
            <div className={`min-h-0 lg:h-full ${selected ? '' : 'max-lg:hidden'}`}>
              <Button variant="ghost" size="sm" className="mb-2 lg:hidden" onClick={() => setSelected('')}>
                <ArrowLeftIcon aria-hidden="true" /> All machines
              </Button>
              <MachinePanel
                key={current.id}
                deviceId={current.id}
                deviceName={current.name}
                job={runningOn(current.id)}
                activity={current.activity}
                canEdit={canEdit}
                onAction={(action, remaining) =>
                  setOpen({ action, remaining, deviceId: current.id, job: runningOn(current.id) })
                }
                onPause={(remaining) => {
                  const job = runningOn(current.id);

                  if (job) {
                    patch(job, { ended_at: new Date().toISOString(), paused: true, remaining }, 'Job paused');
                  }
                }}
              />
            </div>
          )}
        </div>
      );
  } else if (devices.data && cards.data) {
    const sorted = [...all].sort((a, b) => b.started_at.getTime() - a.started_at.getTime());

    content =
      sorted.length === 0 ? (
        <EmptyState
          title="No jobs yet"
          action={<Button onClick={() => setHistory(false)}>Go to machines</Button>}
        />
      ) : (
        <div className="grid gap-2">
          {sorted.map((card) => (
            <JobCardItem
              key={card.id}
              card={card}
              canEdit={canEdit}
              onAddRejects={() => setRejecting(card)}
            />
          ))}
        </div>
      );
  }

  return (
    <PageContainer size="wide">
      <PageHeader
        title={history ? 'Job history' : 'Shop floor'}
        actions={
          <Button variant="outline" onClick={() => setHistory((value) => !value)}>
            {history ? 'Back to machines' : 'History'}
          </Button>
        }
      />
      {canEdit && !history && lists?.every((entry) => entry.options.length === 0) && (
        <p className="text-muted-foreground text-sm">
          <Link to="/production-setup" className="text-foreground underline underline-offset-4">
            Add your operators and items
          </Link>{' '}
          once, then pick them for every job.
        </p>
      )}
      {content}

      {canEdit && openTile && cards.data && (open?.action === 'start' || open?.action === 'change') && (
        <JobDialog
          deviceId={openTile.id}
          deviceName={openTile.name}
          job={runningOn(openTile.id)}
          lastEndedAt={lastEndOn(openTile.id)}
          onClose={close}
        />
      )}
      {open?.action === 'end' && open.job && (
        <EndJobDialog card={open.job} reasons={rejectReasons} onClose={close} />
      )}
      {open?.action === 'rejects' && open.job && (
        <RejectDialog job={open.job} reasons={rejectReasons} onClose={close} />
      )}
      {open?.action === 'move' && open.job && (
        <ContinueDialog job={open.job} remaining={open.remaining} machines={free} onClose={close} />
      )}
      {open?.action === 'why' && openTile && stop && (
        <StopDialog deviceId={openTile.id} reasons={reasons} draft={stop} canDelete={false} onClose={close} />
      )}
      {continuing && (
        <ContinueDialog
          job={continuing}
          remaining={continuing.remaining}
          machines={free}
          onClose={() => setContinuing(undefined)}
        />
      )}
      {rejecting && (
        <RejectDialog job={rejecting} reasons={rejectReasons} onClose={() => setRejecting(undefined)} />
      )}
    </PageContainer>
  );
}
