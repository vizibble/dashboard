import { BellIcon } from '@phosphor-icons/react';

import type { AlertBuilder } from '@/app/pages/alerts/builder/hooks/use-alert-builder';
import { Indicator } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { Skeleton } from '@/app/shared/components/ui/skeleton';
import { Spinner } from '@/app/shared/components/ui/spinner';
import { ApiClientError } from '@/app/shared/utils/api-request';
import { getErrorMessage } from '@/app/shared/utils/error-message';
import { pluralise } from '@/app/shared/utils/pluralise';

const valueFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

const MAX_LISTED = 6;

function RightNow({ devices }: { devices: NonNullable<AlertBuilder['check']['result']>['devices'] }) {
  const meeting = devices.filter((device) => device.meets_condition);

  const listed = [...meeting, ...devices.filter((device) => !device.meets_condition)].slice(0, MAX_LISTED);

  return (
    <section aria-label="Right now" className="bg-card flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Right now</h3>
        {meeting.length > 0 ? (
          <Indicator tone="red">{pluralise(meeting.length, 'device')} would alert</Indicator>
        ) : (
          <Indicator tone="green">Nothing would alert</Indicator>
        )}
      </div>
      {devices.length === 0 ? (
        <p className="text-muted-foreground text-sm">No devices report this parameter yet.</p>
      ) : (
        <ul className="divide-y text-sm">
          {listed.map((device) => (
            <li key={device.device_id} className="flex items-center justify-between gap-3 py-2">
              <span className="truncate">{device.device_name}</span>
              <span
                className={
                  device.meets_condition
                    ? 'font-semibold text-red-700 dark:text-red-400'
                    : 'text-muted-foreground'
                }
              >
                {device.value === null ? 'No data' : valueFormat.format(device.value)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The alert checked against current data, and the email it sends. The email's look is fixed. */
export function AlertPreview({ check }: Pick<AlertBuilder, 'check'>) {
  const { result, isReady, isChecking, isError, error, retry } = check;

  // A draft the server can't check yet is a normal state, not a failure.
  const refused = isError && error instanceof ApiClientError && error.status === 400;

  if (!isReady || (refused && !result)) {
    return (
      <div className="bg-muted/50 flex flex-1 items-center justify-center rounded-lg border p-6">
        <EmptyState
          icon={BellIcon}
          title="Your alert email will appear here"
          description="Choose a parameter and a limit to see which devices would alert right now."
        />
      </div>
    );
  }

  if (isError && !result) {
    return (
      <div className="bg-muted/50 flex flex-1 items-center justify-center rounded-lg border p-6">
        <ErrorState
          title="Couldn't check this alert"
          message={getErrorMessage(error, 'Check your connection and try again.')}
          onRetry={retry}
        />
      </div>
    );
  }

  return (
    <section aria-labelledby="alert-preview-heading" className="flex min-h-0 w-full flex-1 flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 id="alert-preview-heading" className="text-sm font-semibold">
          Preview
        </h2>
        {isChecking && (
          <span role="status" className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
            <Spinner className="size-3" /> Updating
          </span>
        )}
      </div>
      {result ? (
        <>
          <RightNow devices={result.devices} />
          <div className="bg-muted/50 flex min-h-64 flex-1 justify-center overflow-hidden rounded-lg border p-2 sm:p-4">
            <iframe
              title="Alert email preview"
              srcDoc={result.html}
              // The email only displays here; it can't run scripts or reach the app.
              sandbox=""
              className="h-full w-full max-w-[640px] rounded-md bg-white shadow-sm"
            />
          </div>
        </>
      ) : (
        <Skeleton className="h-full w-full rounded-lg" />
      )}
    </section>
  );
}
