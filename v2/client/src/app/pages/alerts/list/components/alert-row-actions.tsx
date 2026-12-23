import {
  ClockCounterClockwiseIcon,
  FlaskIcon,
  PauseIcon,
  PencilSimpleIcon,
  PlayIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useNavigate } from 'react-router-dom';

import { useAlertDialogs, useAlertQuickActions } from '@/app/pages/alerts/shared/hooks/use-alert-actions';
import type { AlertSummary } from '@/app/pages/alerts/shared/types';
import { RowActions } from '@/app/shared/components/table/row-actions';

/** The "…" menu of an alert, in the table and on its card. */
export function AlertRowActions({ alert }: { alert: Pick<AlertSummary, 'id' | 'name' | 'enabled'> }) {
  const { can, openDelete, openHistory } = useAlertDialogs();

  const { toggle, test } = useAlertQuickActions();

  const navigate = useNavigate();

  return (
    <RowActions
      label={alert.name}
      actions={[
        can.update && {
          label: 'Edit',
          icon: <PencilSimpleIcon />,
          onClick: () => void navigate(`/alerts/${alert.id}`),
        },
        can.update && {
          label: 'Send test to me',
          icon: <FlaskIcon />,
          onClick: () => void test(alert.id),
        },
        { label: 'History', icon: <ClockCounterClockwiseIcon />, onClick: () => openHistory(alert.id) },
        'separator',
        can.update && {
          label: alert.enabled ? 'Pause' : 'Resume',
          icon: alert.enabled ? <PauseIcon /> : <PlayIcon />,
          onClick: () => void toggle(alert.id, !alert.enabled),
        },
        can.delete && {
          label: 'Delete',
          icon: <TrashIcon />,
          destructive: true,
          onClick: () => openDelete(alert.id),
        },
      ]}
    />
  );
}
