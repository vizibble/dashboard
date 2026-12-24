import { useParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { AlertBuilderView } from '@/app/pages/alerts/builder/components/alert-builder';
import { useFetchAlert } from '@/app/pages/alerts/shared/hooks/use-alert-queries';
import { draftFromAlert, emptyAlertDraft } from '@/app/pages/alerts/shared/lib/alert-draft';
import { DetailNotFound } from '@/app/shared/components/layout/detail-not-found';
import { LoadingState } from '@/app/shared/components/states/loading-state';

const BACK = { to: '/alerts', label: 'Alerts' };

function ExistingAlert({ alertId }: { alertId: string }) {
  const { organisation } = useOrganisationContext();

  const { data: alert, isPending, isError, error, refetch } = useFetchAlert(organisation.id, alertId);

  if (isPending) {
    return <LoadingState label="Loading alert" variant="fullscreen" />;
  }

  if (isError || !alert) {
    return <DetailNotFound error={error} entity="Alert" back={BACK} onRetry={() => void refetch()} />;
  }

  // Keyed by id so opening another alert starts from its saved state.
  return <AlertBuilderView key={alert.id} initialDraft={draftFromAlert(alert)} alert={alert} />;
}

export function AlertBuilderPage() {
  const { alertId } = useParams();

  if (!alertId) {
    return <AlertBuilderView initialDraft={emptyAlertDraft()} alert={undefined} />;
  }

  return <ExistingAlert alertId={alertId} />;
}
