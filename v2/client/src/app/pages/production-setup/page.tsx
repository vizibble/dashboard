import { PickListsSection } from '@/app/pages/production-setup/components/pick-lists-section';
import { StopReasonsSection } from '@/app/pages/production-setup/components/stop-reasons-section';
import { WorkingDaySection } from '@/app/pages/production-setup/components/working-day-section';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';

/** How the plant runs: working day, shifts and stop reasons. */
export function ProductionSetupPage() {
  return (
    <PageContainer size="normal">
      <PageHeader title="Production setup" description="Time zone, shifts, stop reasons and lists." />
      <WorkingDaySection />
      <StopReasonsSection />
      <PickListsSection />
    </PageContainer>
  );
}
