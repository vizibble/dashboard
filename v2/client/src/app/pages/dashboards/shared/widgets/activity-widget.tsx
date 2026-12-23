import type { Stop } from '@vizibble/shared/activity';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { StopDialog } from '@/app/pages/activity/shared/components/stop-dialog';
import { Timeline } from '@/app/pages/activity/shared/components/timeline';
import { useWidgetActivities } from '@/app/pages/dashboards/shared/hooks/use-widget-activities';
import { RuleState } from '@/app/pages/dashboards/shared/widgets/rule-state';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { useFetchStopReasons } from '@/app/pages/production-setup/shared/hooks/use-stop-reason-queries';

type Editing = { deviceId: string; stop?: Stop; draft?: { from: Date; to: Date } };

/** Running / idle / off per device from the template's running rule. Click an idle block to log why. */
export function ActivityWidget({ result }: WidgetViewProps) {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const { data: reasons = [] } = useFetchStopReasons(organisation.id);

  const { rows, isPending, error } = useWidgetActivities(result);

  const [editing, setEditing] = useState<Editing>();

  const canLog = can({ context: ['update'] });

  const ruled = rows.filter((row) => row.activity.has_rule);

  if (isPending || error || ruled.length === 0) {
    return <RuleState isPending={isPending} error={error} />;
  }

  return (
    <div className="scrollbar-subtle flex h-full flex-col justify-center gap-3 overflow-y-auto">
      {ruled.map(({ device, activity }, index) => (
        <div key={device.id} className="min-w-0 space-y-1">
          {ruled.length > 1 && (
            <p className="text-muted-foreground truncate text-xs font-medium">{device.name}</p>
          )}
          <Timeline
            activity={activity}
            timezone={result.range.timezone}
            showAxis={index === ruled.length - 1}
            onStop={
              canLog
                ? (item) =>
                    setEditing(
                      item.stop
                        ? { deviceId: device.id, stop: item.stop }
                        : { deviceId: device.id, draft: { from: item.from, to: item.to } },
                    )
                : undefined
            }
          />
        </div>
      ))}
      {editing && (
        <StopDialog
          deviceId={editing.deviceId}
          reasons={reasons}
          stop={editing.stop}
          draft={editing.draft}
          canDelete={can({ context: ['delete'] })}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}
