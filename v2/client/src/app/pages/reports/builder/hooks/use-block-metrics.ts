import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useDiscoverMetrics } from '@/app/pages/dashboards/shared/hooks/use-dashboard-queries';
import { scopeOf } from '@/app/pages/reports/shared/lib/report-draft';
import type { ReportBlockSource } from '@/app/pages/reports/shared/types';

/** Parameters recorded by a block's devices, shared by every metric picker in the block. */
export function useBlockMetrics(sources: ReportBlockSource[]) {
  const { organisation } = useOrganisationContext();

  return useDiscoverMetrics(organisation.id, scopeOf(sources));
}
