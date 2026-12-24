import type { ReactNode } from 'react';

import { DashboardBody } from '@/app/pages/dashboards/shared/components/workspace/dashboard-body';
import { DashboardDialogs } from '@/app/pages/dashboards/shared/components/workspace/dashboard-dialogs';
import { DashboardHeading } from '@/app/pages/dashboards/shared/components/workspace/dashboard-heading';
import {
  DashboardWorkspaceContext,
  useDashboardWorkspace,
  useDashboardWorkspaceState,
} from '@/app/pages/dashboards/shared/hooks/use-dashboard-workspace';
import type { DashboardTarget } from '@/app/pages/dashboards/shared/types';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { useFullscreen } from '@/app/shared/hooks/use-fullscreen';
import { cn } from '@/app/shared/utils/cn';

type DashboardWorkspaceProviderProps = {
  target: DashboardTarget;
  children: ReactNode;
};

/**
 * Shared state for organisation, location and device dashboards: the open dashboard, its period,
 * its layout and its dialogs. Pages and sections render their own layout inside it.
 */
function DashboardWorkspaceProvider({ target, children }: DashboardWorkspaceProviderProps) {
  const state = useDashboardWorkspaceState(target);

  const {
    target: fullscreenTarget,
    active: isFullscreen,
    toggle: toggleFullscreen,
    supported: canFullscreen,
  } = useFullscreen();

  const fullscreen = canFullscreen
    ? { target: fullscreenTarget, active: isFullscreen, toggle: toggleFullscreen }
    : null;

  return (
    <DashboardWorkspaceContext value={{ ...state, fullscreen }}>
      {children}
      <DashboardDialogs />
    </DashboardWorkspaceContext>
  );
}

/** Full screen: a solid background and its own scroll. */
const FULLSCREEN = '[&:fullscreen]:bg-background [&:fullscreen]:overflow-y-auto';

type DashboardSectionProps = {
  target: DashboardTarget;
  title?: string;
  description?: string;
  /** `page` is a page of its own; `section` sits on a record's detail page. */
  variant?: 'page' | 'section';
};

/** The dashboards of an organisation or record: a page of their own, or a section of a detail page. */
export function DashboardSection({
  target,
  title = 'Dashboard',
  description,
  variant = 'section',
}: DashboardSectionProps) {
  return (
    <DashboardWorkspaceProvider target={target}>
      <DashboardSectionContent title={title} description={description} variant={variant} />
    </DashboardWorkspaceProvider>
  );
}

function DashboardSectionContent({
  title,
  description,
  variant,
}: Required<Pick<DashboardSectionProps, 'title' | 'variant'>> & Pick<DashboardSectionProps, 'description'>) {
  const { fullscreen } = useDashboardWorkspace();

  const content = (
    <>
      <DashboardHeading variant={variant} title={title} description={description} />
      <DashboardBody />
    </>
  );

  if (variant === 'page') {
    return (
      <PageContainer ref={fullscreen?.target} className={cn(FULLSCREEN, '[&:fullscreen]:pt-6')}>
        {content}
      </PageContainer>
    );
  }

  return (
    <div ref={fullscreen?.target} className={cn(FULLSCREEN, 'flex flex-col gap-5 [&:fullscreen]:p-6')}>
      {content}
    </div>
  );
}
