import { createContext, useContext } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermission } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { useDashboardDialogs } from '@/app/pages/dashboards/shared/hooks/use-dashboard-dialogs';
import { useDashboardFilters } from '@/app/pages/dashboards/shared/hooks/use-dashboard-filters';
import {
  useFetchDashboard,
  useFetchDashboards,
} from '@/app/pages/dashboards/shared/hooks/use-dashboard-queries';
import { useDashboardResults } from '@/app/pages/dashboards/shared/hooks/use-dashboard-results';
import { useDashboardSelection } from '@/app/pages/dashboards/shared/hooks/use-dashboard-selection';
import { useLayoutEditor } from '@/app/pages/dashboards/shared/hooks/use-layout-editor';
import type { DashboardTarget } from '@/app/pages/dashboards/shared/types';

/**
 * Everything one dashboard workspace needs: the dashboards on this page, the open one and
 * its data, the layout editor and which dialog is open. Built once by DashboardWorkspace and
 * read by its parts through `useDashboardWorkspace`, instead of being passed down as props.
 */
export function useDashboardWorkspaceState(target: DashboardTarget) {
  // Editing an existing dashboard is decided per dashboard by the API (`can_edit`).
  const canCreate = usePermission({ dashboard: ['create'] });

  const { organisation } = useOrganisationContext();

  const {
    data: dashboards = [],
    isPending: isListPending,
    isError: isListError,
  } = useFetchDashboards(organisation.id, target);

  const { selectedId, select, clear } = useDashboardSelection(dashboards);

  const { data: dashboard, isPending: isDashboardPending } = useFetchDashboard(organisation.id, selectedId);

  const { filters, setFilters } = useDashboardFilters(dashboard);

  const layout = useLayoutEditor(dashboard);

  const results = useDashboardResults(dashboard, filters);

  const dialogs = useDashboardDialogs();

  /** Opens the widget editor, entering edit mode first so the new widget can be placed. */
  const addWidget = () => {
    if (!layout.editing) {
      layout.start();
    }
    dialogs.addWidget();
  };

  /** A new dashboard opens straight into edit mode with the widget editor. */
  const openCreated = (dashboardId: string) => {
    dialogs.closeDashboard();
    select(dashboardId);
    layout.start();
    dialogs.addWidget();
  };

  return {
    target,
    canCreate,
    dashboards,
    isLoading: isListPending || Boolean(selectedId && isDashboardPending),
    isError: isListError,
    selectedId,
    select,
    clearSelection: clear,
    dashboard,
    filters,
    setFilters,
    layout,
    results,
    dialogs,
    addWidget,
    openCreated,
  };
}

/** Dashboard workspace state shared with descendants through context. */
export type DashboardWorkspaceState = ReturnType<typeof useDashboardWorkspaceState> & {
  /** Full-screen (TV) view; null where the browser can't do it. */
  fullscreen: { target: (element: HTMLElement | null) => void; active: boolean; toggle: () => void } | null;
};

export const DashboardWorkspaceContext = createContext<DashboardWorkspaceState | null>(null);

/** The surrounding dashboard workspace. Only valid inside DashboardWorkspaceProvider. */
export function useDashboardWorkspace(): DashboardWorkspaceState {
  const workspace = useContext(DashboardWorkspaceContext);

  if (!workspace) {
    throw new Error('useDashboardWorkspace must be used inside DashboardWorkspaceProvider');
  }

  return workspace;
}
