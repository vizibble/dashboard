import { BrandLogo } from '@/app/shared/components/brand-logo';
import { cn } from 'cn';
import { Link, Outlet } from 'react-router-dom';
import authLayoutImage from '../../../assets/images/auth-layout.webp';

export function AuthLayout() {
  return (
    <div className="grid min-h-svh lg:grid-cols-5">
      <div className="col-span-3 flex flex-col justify-between p-6 md:p-10">
        <BrandLogo />
        <div className="flex flex-1 items-center justify-center py-8">
          <div className={cn('w-full max-w-sm')}>
            <Outlet />
          </div>
        </div>
        <footer className="text-muted-foreground border-border/40 flex w-full flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs">
          <div className="flex w-full items-center justify-center gap-3">
            <Link to="/privacy" className="hover:text-foreground underline-offset-4 hover:underline">
              Privacy Policy
            </Link>
            <span className="text-border">•</span>
            <Link to="/terms" className="hover:text-foreground underline-offset-4 hover:underline">
              Terms of Service
            </Link>
            <span className="text-border">•</span>
            <Link to="/cookies" className="hover:text-foreground underline-offset-4 hover:underline">
              Cookies
            </Link>
          </div>
        </footer>
      </div>
      <div className="relative col-span-2 hidden min-h-svh overflow-hidden lg:block">
        <img
          src={authLayoutImage}
          alt="Vizibble industrial monitoring illustration featuring its cyan mascot, production dashboard, quality inspection, and custom ERP solutions."
          width={1600}
          height={1838}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      </div>
    </div>
  );
}
