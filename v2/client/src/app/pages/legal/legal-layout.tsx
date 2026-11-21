import { Link, Outlet } from 'react-router-dom';

import { BrandLogo } from '@/app/shared/components/brand-logo';

const legalLinks = [
  { name: 'Privacy Policy', path: '/privacy' },
  { name: 'Terms of Service', path: '/terms' },
  { name: 'Cookie Policy', path: '/cookies' },
];

export function LegalLayout() {
  return (
    <div className="bg-background text-foreground flex min-h-screen flex-col">
      <header className="bg-background/95 supports-backdrop-filter:bg-background/60 border-border/60 sticky top-0 z-40 w-full border-b backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
          <BrandLogo />
        </div>
      </header>
      <main className="flex-1 py-10 sm:py-14">
        <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">
          <Outlet />
        </div>
      </main>
      <footer className="border-border bg-muted/20 border-t">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-4 px-4 py-6 sm:flex-row sm:px-6">
          <nav
            className="text-muted-foreground flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs"
            aria-label="Footer navigation"
          >
            {legalLinks.map((link, index) => (
              <span key={link.path} className="inline-flex items-center gap-3">
                <Link to={link.path} className="hover:text-foreground transition-colors">
                  {link.name}
                </Link>
                {index < legalLinks.length - 1 && (
                  <span className="text-border" aria-hidden="true">
                    •
                  </span>
                )}
              </span>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
