import { useParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { ReportBuilderView } from '@/app/pages/reports/builder/components/report-builder';
import { useFetchReport } from '@/app/pages/reports/shared/hooks/use-report-queries';
import { draftFromReport, emptyDraft } from '@/app/pages/reports/shared/lib/report-draft';
import { DetailNotFound } from '@/app/shared/components/layout/detail-not-found';
import { LoadingState } from '@/app/shared/components/states/loading-state';

const BACK = { to: '/reports', label: 'Reports' };

function NewReport() {
  return <ReportBuilderView initialDraft={emptyDraft()} report={undefined} />;
}

function ExistingReport({ reportId }: { reportId: string }) {
  const { organisation } = useOrganisationContext();

  const { data: report, isPending, isError, error, refetch } = useFetchReport(organisation.id, reportId);

  if (isPending) {
    return <LoadingState label="Loading report" variant="fullscreen" />;
  }

  if (isError || !report) {
    return <DetailNotFound error={error} entity="Report" back={BACK} onRetry={() => void refetch()} />;
  }

  // Keyed by id so opening another report starts from its saved state.
  return <ReportBuilderView key={report.id} initialDraft={draftFromReport(report)} report={report} />;
}

export function ReportBuilderPage() {
  const { reportId } = useParams();

  if (!reportId) {
    return <NewReport />;
  }

  return <ExistingReport reportId={reportId} />;
}
