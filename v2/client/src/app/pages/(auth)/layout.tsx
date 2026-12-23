import { BrandLogo } from '@/app/shared/components/layout/brand-logo';
import { LEGAL_URLS } from '@/app/shared/utils/legal-links';
import { cn } from 'cn';
import { Outlet } from 'react-router-dom';
import authLayoutImage from '../../../assets/images/auth-layout.webp';

export function AuthLayout() {
  return (
    <div className="bg-app grid min-h-svh lg:grid-cols-5">
      <div className="col-span-3 flex flex-col justify-between p-6 md:p-10">
        <BrandLogo />
        <div className="flex flex-1 items-center justify-center py-8">
          <div className={cn('w-full max-w-sm')}>
            <Outlet />
          </div>
        </div>
        <footer className="text-muted-foreground flex w-full flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs">
          <div className="flex w-full items-center justify-center gap-3">
            <a
              href={LEGAL_URLS.privacy}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground underline-offset-4 hover:underline"
            >
              Privacy Policy
            </a>
            <span className="text-border">•</span>
            <a
              href={LEGAL_URLS.terms}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground underline-offset-4 hover:underline"
            >
              Terms of Service
            </a>
            <span className="text-border">•</span>
            <a
              href={LEGAL_URLS.cookies}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground underline-offset-4 hover:underline"
            >
              Cookies
            </a>
          </div>
        </footer>
      </div>
      <div className="relative col-span-2 m-3 hidden overflow-hidden rounded-[1.75rem] lg:block">
        <img
          src={authLayoutImage}
          alt="Vizibble industrial monitoring illustration featuring its cyan mascot, production dashboard, quality inspection, and custom ERP solutions."
          width={1600}
          height={1838}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover object-center"
        />
      </div>
    </div>
  );
}
