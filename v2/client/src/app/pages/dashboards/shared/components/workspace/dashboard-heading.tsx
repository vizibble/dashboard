import {
  ArrowsInIcon,
  ArrowsOutIcon,
  GearSixIcon,
  PencilSimpleIcon,
  PlusIcon,
  ShareNetworkIcon,
  TrashIcon,
} from '@phosphor-icons/react';

import { DashboardSwitcher } from '@/app/pages/dashboards/shared/components/workspace/dashboard-switcher';
import {
  useDashboardWorkspace,
  type DashboardWorkspaceState,
} from '@/app/pages/dashboards/shared/hooks/use-dashboard-workspace';
import { useNarrowScreen } from '@/app/pages/dashboards/shared/hooks/use-narrow-screen';
import { PageHeader, PageMenu, type PageMenuItem } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';

const DRAG_HINT = 'Drag to move, drag a corner to resize, then save.';

const MENU_HINT = "Use each widget's menu to resize, then save.";

type DashboardHeadingProps = {
  /** `page` owns the page header; `section` sits under an existing record page. */
  variant: 'page' | 'section';
  /** Shown until a dashboard is open. */
  title: string;
  /** Page description shown when the open dashboard has none of its own. */
  description?: string;
};

/** Title, dashboard switcher and actions for the open dashboard. */
export function DashboardHeading({ variant, title, description }: DashboardHeadingProps) {
  const { dashboards, dashboard, layout, canCreate, dialogs, fullscreen } = useDashboardWorkspace();

  const hasDashboards = dashboards.length > 0;

  const name = dashboard?.name ?? title;

  const menu = dashboardMenu({ dashboard, layout, dialogs, fullscreen });

  const editingHint = useNarrowScreen() ? MENU_HINT : DRAG_HINT;

  if (variant === 'page') {
    return (
      <PageHeader
        title={name}
        titleContent={hasDashboards ? <DashboardSwitcher name={name} /> : undefined}
        description={layout.editing ? editingHint : (dashboard?.description ?? description)}
        actions={
          hasDashboards ? (
            <DashboardActions />
          ) : (
            canCreate && (
              <Button size="sm" onClick={dialogs.createDashboard}>
                <PlusIcon aria-hidden="true" />
                New dashboard
              </Button>
            )
          )
        }
        menu={hasDashboards ? menu : undefined}
      />
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
      <div className="min-w-0">
        <h2 className="truncate text-base font-semibold">
          {hasDashboards ? <DashboardSwitcher name={name} /> : name}
        </h2>
        {layout.editing && <p className="text-muted-foreground text-xs">{editingHint}</p>}
      </div>
      {hasDashboards && (
        <div className="flex flex-wrap items-center gap-2">
          <DashboardActions />
          {menu.length > 0 && <PageMenu items={menu} />}
        </div>
      )}
    </div>
  );
}

/** Overflow menu for the page header. Empty while editing the layout. */
function dashboardMenu({
  dashboard,
  layout,
  dialogs,
  fullscreen,
}: Pick<DashboardWorkspaceState, 'dashboard' | 'layout' | 'dialogs' | 'fullscreen'>): PageMenuItem[] {
  const menu: PageMenuItem[] = [];

  if (layout.editing) {
    return menu;
  }
  if (fullscreen) {
    menu.push({
      label: fullscreen.active ? 'Exit full screen' : 'Full screen',
      icon: fullscreen.active ? ArrowsInIcon : ArrowsOutIcon,
      onSelect: fullscreen.toggle,
    });
  }
  if (dashboard?.can_edit) {
    menu.push(
      { label: 'Share', icon: ShareNetworkIcon, onSelect: () => dialogs.share(dashboard) },
      { label: 'Settings', icon: GearSixIcon, onSelect: () => dialogs.openSettings(dashboard) },
      { label: 'Delete', icon: TrashIcon, destructive: true, onSelect: dialogs.deleteDashboard },
    );
  }

  return menu;
}

/** Edit-mode toolbar, or the Edit button. */
function DashboardActions() {
  const { dashboard, layout, dialogs } = useDashboardWorkspace();

  if (layout.editing) {
    return (
      <>
        <Button variant="outline" size="sm" onClick={dialogs.addWidget}>
          <PlusIcon aria-hidden="true" />
          Add widget
        </Button>
        <Button variant="ghost" size="sm" onClick={layout.cancel} disabled={layout.isSaving}>
          Cancel
        </Button>
        <Button size="sm" onClick={() => void layout.save()} loading={layout.isSaving}>
          Save
        </Button>
      </>
    );
  }

  if (!dashboard?.can_edit) {
    return null;
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={layout.start}
      aria-label="Edit dashboard"
      className="max-md:hidden"
    >
      <PencilSimpleIcon aria-hidden="true" />
      Edit
    </Button>
  );
}
