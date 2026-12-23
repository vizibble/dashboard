import { useState } from 'react';
import { Link } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchDeviceContext } from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { Button } from '@/app/shared/components/ui/button';
import { formatRelative, formatTimestamp } from '@/app/shared/utils/time/format-date';

const show = (value: string | number | null) => (value === null ? '—' : String(value));

/** Operator, item, target… on this device now, with recent and planned changes. Entered on the shop floor. */
export function DeviceContextSection({ deviceId }: { deviceId: string }) {
  const { organisation } = useOrganisationContext();

  const { data } = useFetchDeviceContext(organisation.id, deviceId);

  const [now] = useState(() => Date.now());

  if (!data || data.current.length === 0) {
    return null;
  }

  return (
    <section className="surface space-y-3 p-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-medium">Job details</h2>
        <Button size="sm" variant="outline" asChild>
          <Link to="/job-cards">Open shop floor</Link>
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        {data.current.map((key) => (
          <div key={key.id}>
            <dt className="text-muted-foreground text-xs">{key.label}</dt>
            <dd>
              {show(key.value)}
              {key.since && key.value !== null && (
                <span className="text-muted-foreground ml-1 text-xs">{formatRelative(key.since)}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {data.changes.length > 0 && (
        <ul className="divide-y text-sm">
          {data.changes.slice(0, 20).map((change) => (
            <li key={change.id} className="flex items-center justify-between gap-3 py-1.5">
              <span>
                {change.label}: {show(change.value)}
                <span className="text-muted-foreground ml-2 text-xs">
                  {change.at.getTime() > now ? 'Planned · ' : ''}
                  {formatTimestamp(change.at, undefined)} ·{' '}
                  {change.source === 'device' ? 'Machine' : (change.set_by ?? 'User')}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
