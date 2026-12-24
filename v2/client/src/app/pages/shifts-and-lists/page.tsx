import { PickListsSection } from '@/app/pages/shifts-and-lists/components/pick-lists-section';
import { WorkingDaySection } from '@/app/pages/shifts-and-lists/components/working-day-section';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';

/** How the plant runs: working day, shifts and the lists people pick from. */
export function ShiftsAndListsPage() {
  return (
    <PageContainer size="wide">
      <PageHeader title="Shifts and lists" />
      <WorkingDaySection />
      <PickListsSection />
    </PageContainer>
  );
}
