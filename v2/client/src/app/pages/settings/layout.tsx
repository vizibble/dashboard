import { Outlet } from 'react-router-dom';

import { PageContainer } from '@/app/shared/components/layout/page-container';

/** Settings frame. Sections are picked from the settings popup in the top bar. */
export function SettingsLayout() {
  return (
    <PageContainer size="normal" className="flex flex-col gap-6">
      <Outlet />
    </PageContainer>
  );
}
