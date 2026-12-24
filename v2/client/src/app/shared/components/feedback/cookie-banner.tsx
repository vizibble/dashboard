import { CookieIcon, X } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';

const STORAGE_KEY = 'vizibble_cookie_consent_v1';

export function CookieBanner() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Check if consent has already been recorded
    try {
      const consent = localStorage.getItem(STORAGE_KEY);

      if (!consent) {
        // Small delay so it smoothly appears after initial page load
        const timer = setTimeout(() => setIsVisible(true), 1200);

        return () => clearTimeout(timer);
      }
    } catch {
      // Ignore localStorage access failures (e.g. privacy mode)
    }
  }, []);

  const handleAccept = (choice: 'all' | 'essential') => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ choice, timestamp: new Date().toISOString() }));
    } catch {
      // Ignore storage errors
    }
    setIsVisible(false);
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.aside
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          role="region"
          aria-label="Cookie consent"
          className="border-border/80 bg-card/95 fixed inset-x-4 bottom-4 z-50 rounded-2xl border p-5 shadow-2xl backdrop-blur-md sm:right-6 sm:bottom-6 sm:left-auto sm:max-w-md"
        >
          <div className="flex items-start gap-4">
            <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl">
              <CookieIcon className="size-5" weight="duotone" aria-hidden="true" />
            </div>

            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-foreground text-sm font-semibold tracking-tight">
                  Cookies & Data Privacy
                </h3>
                <button
                  type="button"
                  onClick={() => handleAccept('essential')}
                  className="text-muted-foreground hover:text-foreground rounded-md p-1 transition-colors"
                  aria-label="Dismiss cookie notice"
                >
                  <X className="size-4" />
                </button>
              </div>

              <p className="text-muted-foreground text-xs leading-relaxed">
                We use essential cookies to maintain secure sessions and save your dashboard workspace
                preferences. Read our{' '}
                <Link to="/cookies" className="text-primary underline-offset-2 hover:underline">
                  Cookie Policy
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="text-primary underline-offset-2 hover:underline">
                  Privacy Policy
                </Link>{' '}
                to learn more.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button
                  size="sm"
                  className="h-8 px-3.5 text-xs font-medium"
                  onClick={() => handleAccept('all')}
                >
                  Accept All
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-3 text-xs font-medium"
                  onClick={() => handleAccept('essential')}
                >
                  Essential Only
                </Button>
              </div>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
