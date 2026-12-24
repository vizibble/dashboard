import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * With unsaved changes, closing the tab asks the browser to confirm, and following an in-app
 * link (back link, sidebar) asks us to confirm first.
 */
export function useLeaveGuard(isDirty: boolean) {
  const navigate = useNavigate();

  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    if (!isDirty) {
      return;
    }
    const warnOnUnload = (event: BeforeUnloadEvent) => event.preventDefault();

    const interceptLinks = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;

      if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || link.getAttribute('target')) {
        return;
      }
      const url = new URL(link.getAttribute('href') ?? '', window.location.href);

      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setPendingHref(url.pathname + url.search);
    };

    window.addEventListener('beforeunload', warnOnUnload);
    document.addEventListener('click', interceptLinks, true);

    return () => {
      window.removeEventListener('beforeunload', warnOnUnload);
      document.removeEventListener('click', interceptLinks, true);
    };
  }, [isDirty]);

  return {
    pendingHref,
    stay: () => setPendingHref(null),
    leave: () => {
      if (pendingHref) {
        void navigate(pendingHref);
      }
      setPendingHref(null);
    },
  };
}
