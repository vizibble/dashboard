import { useState } from 'react';
import { Link } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchDeviceContext } from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { Badge } from '@/app/shared/components/ui/badge';
import { Button } from '@/app/shared/components/ui/button';
import { formatRelative, formatTimestamp } from '@/app/shared/utils/time/format-date';

const show = (value: string | number | null) => (value === null ? '—' : String(value));

/** Operator, item, target… on this device now, with recent and planned changes. Entered on the Jobs page. */
export function DeviceContextSection({ deviceId }: { deviceId: string }) {
  const { organisation } = useOrganisationContext();

  const { data } = useFetchDeviceContext(organisation.id, deviceId);

  const [now] = useState(() => Date.now());

  if (!data || data.current.length === 0) {
    return null;
  }

  return (
    <FormView>
      <FormSection
        title="Job details"
        columns={1}
        actions={
          <Button size="sm" variant="outline" asChild>
            <Link to="/job-cards">Go to jobs</Link>
          </Button>
        }
      >
        <dl className="grid grid-cols-2 gap-x-8 gap-y-6 md:grid-cols-4">
          {data.current.map((key) => (
            <div key={key.id} className="min-w-0">
              <dt className="text-muted-foreground text-sm">{key.label}</dt>
              <dd className="mt-1 text-2xl leading-tight font-light tracking-tight wrap-break-word tabular-nums">
                {show(key.value)}
              </dd>
              {key.since && key.value !== null && (
                <dd className="text-muted-foreground mt-1 text-xs">Set {formatRelative(key.since)}</dd>
              )}
            </div>
          ))}
        </dl>
        {data.changes.length > 0 && (
          <ul aria-label="Changes" className="mt-2 divide-y border-t text-sm">
            {data.changes.slice(0, 20).map((change) => (
              <li key={change.id} className="grid gap-x-6 py-2.5 sm:grid-cols-[12rem_1fr_auto]">
                <span className="text-muted-foreground tabular-nums">
                  {formatTimestamp(change.at, undefined)}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {change.label}: {show(change.value)}
                  {change.at.getTime() > now && <Badge variant="secondary">Planned</Badge>}
                </span>
                <span className="text-muted-foreground">
                  {change.source === 'device' ? 'Device' : (change.set_by ?? 'User')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </FormSection>
    </FormView>
  );
}
