import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import { TooltipProvider } from '@/components/ui/tooltip';

import { DesktopSidebar } from '@/app/shared/components/navigation/desktop-sidebar';
import { MobileNavigation } from '@/app/shared/components/navigation/mobile-navigation';
import { RouteFallback } from '@/app/shared/components/states/route-fallback';
import { useTheme } from '@/app/shared/hooks/use-theme';

export function Layout() {
  const { theme, toggleTheme } = useTheme();

  // Re-animate per top-level section only, so moving inside a page (e.g. between dashboards) keeps its state.
  const section = useLocation().pathname.split('/')[1];

  return (
    <TooltipProvider>
      <div className="bg-background text-foreground flex h-dvh w-full overflow-hidden pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
        <DesktopSidebar theme={theme} onToggleTheme={toggleTheme} />
        <main key={section} id="main-content" className="animate-page-in flex-1 overflow-y-auto">
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </main>
        <MobileNavigation theme={theme} onToggleTheme={toggleTheme} />
      </div>
    </TooltipProvider>
  );
}
