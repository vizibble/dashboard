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
import { useFullscreen } from '@/app/shared/hooks/use-fullscreen';

type DashboardWorkspaceProviderProps = {
  target: DashboardTarget;
  children: ReactNode;
};

/**
 * Shared state for organisation, location and device dashboards: the open dashboard, its period,
 * its layout and its dialogs. Pages and sections render their own layout inside it.
 */
export function DashboardWorkspaceProvider({ target, children }: DashboardWorkspaceProviderProps) {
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

type DashboardSectionProps = {
  target: DashboardTarget;
  title?: string;
};

/** The dashboards of a record, shown as a section of its detail page. */
export function DashboardSection({ target, title = 'Dashboard' }: DashboardSectionProps) {
  return (
    <DashboardWorkspaceProvider target={target}>
      <DashboardSectionContent title={title} />
    </DashboardWorkspaceProvider>
  );
}

function DashboardSectionContent({ title }: { title: string }) {
  const { fullscreen } = useDashboardWorkspace();

  return (
    <div
      ref={fullscreen?.target}
      className="[&:fullscreen]:bg-background flex flex-col gap-5 [&:fullscreen]:overflow-y-auto [&:fullscreen]:p-6"
    >
      <DashboardHeading variant="section" title={title} />
      <DashboardBody />
    </div>
  );
}
