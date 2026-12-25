import { motion } from 'motion/react';
import { Suspense, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import { TooltipProvider } from '@/components/ui/tooltip';

import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { BottomNavigation, TopNavigation } from '@/app/shared/components/navigation/top-navigation';
import { ErrorBoundary } from '@/app/shared/components/states/error-boundary';
import { RouteFallback } from '@/app/shared/components/states/route-fallback';
import { useTheme } from '@/app/shared/hooks/use-theme';
import { ease } from '@/app/shared/utils/motion';

export function Layout() {
  const { theme, toggleTheme } = useTheme();

  const { can } = usePermissions();

  // Re-animate per top-level section only, so moving inside a page (e.g. between dashboards) keeps its state.
  const section = useLocation().pathname.split('/')[1];

  useEffect(() => {
    const name = (section ?? '').replaceAll('-', ' ');

    document.title = name ? `${name.charAt(0).toUpperCase()}${name.slice(1)} · Vizibble` : 'Vizibble';

    return () => {
      document.title = 'Vizibble';
    };
  }, [section]);

  return (
    <TooltipProvider>
      {/* One continuous backdrop: the top bar, page heads and cards all sit directly on it. */}
      <div className="bg-app text-foreground flex h-dvh w-full flex-col overflow-hidden pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
        <TopNavigation theme={theme} onToggleTheme={toggleTheme} can={can} />
        <motion.main
          key={section}
          id="main-content"
          className="min-h-0 flex-1 overflow-y-auto"
          initial={{ opacity: 0, y: 12, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.32, ease: ease.enter }}
        >
          <ErrorBoundary>
            <Suspense fallback={<RouteFallback />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </motion.main>
        <BottomNavigation can={can} />
      </div>
    </TooltipProvider>
  );
}
