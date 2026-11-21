import { useState } from 'react';

import type { DashboardDetail, Widget } from '@/app/pages/dashboards/shared/types';

/** Which dashboard dialog is open, and for what. Each target is null while its dialog is closed. */
export function useDashboardDialogs() {
  const [widgetTarget, setWidgetTarget] = useState<Widget | 'new' | null>(null);

  const [dashboardTarget, setDashboardTarget] = useState<DashboardDetail | 'new' | null>(null);

  const [removingWidget, setRemovingWidget] = useState<Widget | null>(null);

  const [removingDashboard, setRemovingDashboard] = useState(false);

  const [sharing, setSharing] = useState<DashboardDetail | null>(null);

  return {
    widgetTarget,
    dashboardTarget,
    removingWidget,
    removingDashboard,
    sharing,
    editWidget: setWidgetTarget,
    addWidget: () => setWidgetTarget('new'),
    closeWidget: () => setWidgetTarget(null),
    createDashboard: () => setDashboardTarget('new'),
    openSettings: setDashboardTarget,
    closeDashboard: () => setDashboardTarget(null),
    removeWidget: setRemovingWidget,
    closeRemoveWidget: () => setRemovingWidget(null),
    deleteDashboard: () => setRemovingDashboard(true),
    closeDeleteDashboard: () => setRemovingDashboard(false),
    share: setSharing,
    closeShare: () => setSharing(null),
  };
}

/** Open and close handlers for the dashboard dialogs. */
export type DashboardDialogs = ReturnType<typeof useDashboardDialogs>;
