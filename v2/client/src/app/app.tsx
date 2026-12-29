import '@/styles/globals.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { CheckEmailPage } from '@/app/pages/(auth)/(email)/check-email/page';
import { VerifyEmailPage } from '@/app/pages/(auth)/(email)/verify-email/page';
import { ForgotPasswordPage } from '@/app/pages/(auth)/(password)/forgot-password/page';
import { ResetPasswordPage } from '@/app/pages/(auth)/(password)/reset-password/page';
import { AuthLayout } from '@/app/pages/(auth)/layout';
import { LoginForm } from '@/app/pages/(auth)/login/page';
import { OAuthConsentPage } from '@/app/pages/(auth)/oauth-consent/page';
import { RequireAuth } from '@/app/pages/(auth)/shared/components/require-auth';
import { SignupForm } from '@/app/pages/(auth)/signup/page';

import { AcceptInvitation } from '@/app/pages/(organisation)/accept-invitation/page';
import { OrganisationSetupPage } from '@/app/pages/(organisation)/setup/page';
import { RequireOrganisation } from '@/app/pages/(organisation)/shared/components/require-organisation';
import { RequirePermission } from '@/app/pages/(organisation)/shared/components/require-permission';

import { Layout } from '@/app/layout';
import { DeleteAccountPage } from '@/app/pages/delete-account/page';
import { NotFound } from '@/app/pages/not-found/page';

import { CookieBanner } from '@/app/shared/components/feedback/cookie-banner';
import { ErrorBoundary } from '@/app/shared/components/states/error-boundary';
import { RouteFallback } from '@/app/shared/components/states/route-fallback';
import { Toaster } from '@/app/shared/components/ui/toaster';

/** Signed-in pages load on demand, so the first screen only downloads what it shows. */
// Dashboards
const DashboardsListPage = lazy(() =>
  import('@/app/pages/dashboards/list/page').then((m) => ({ default: m.DashboardsListPage })),
);

const SharedDashboardPage = lazy(() =>
  import('@/app/pages/dashboards/public/page').then((m) => ({ default: m.SharedDashboardPage })),
);

// Devices, locations
const DevicesListPage = lazy(() =>
  import('@/app/pages/devices/list/page').then((m) => ({ default: m.DevicesListPage })),
);

const DeviceDetailPage = lazy(() =>
  import('@/app/pages/devices/detail/page').then((m) => ({ default: m.DeviceDetailPage })),
);

const LocationsTreePage = lazy(() =>
  import('@/app/pages/locations/list/page').then((m) => ({ default: m.LocationsTreePage })),
);

const LocationDetailPage = lazy(() =>
  import('@/app/pages/locations/detail/page').then((m) => ({ default: m.LocationDetailPage })),
);

// Templates
const TemplatesListPage = lazy(() =>
  import('@/app/pages/templates/list/page').then((m) => ({ default: m.TemplatesListPage })),
);

const TemplateDetailPage = lazy(() =>
  import('@/app/pages/templates/detail/page').then((m) => ({ default: m.TemplateDetailPage })),
);

const ShiftsAndListsPage = lazy(() =>
  import('@/app/pages/shifts-and-lists/page').then((m) => ({ default: m.ShiftsAndListsPage })),
);

const JobCardsPage = lazy(() =>
  import('@/app/pages/job-cards/page').then((m) => ({ default: m.JobCardsPage })),
);

// Reports, alerts
const ReportsListPage = lazy(() =>
  import('@/app/pages/reports/list/page').then((m) => ({ default: m.ReportsListPage })),
);

const ReportBuilderPage = lazy(() =>
  import('@/app/pages/reports/builder/page').then((m) => ({ default: m.ReportBuilderPage })),
);

const AlertsListPage = lazy(() =>
  import('@/app/pages/alerts/list/page').then((m) => ({ default: m.AlertsListPage })),
);

const AlertBuilderPage = lazy(() =>
  import('@/app/pages/alerts/builder/page').then((m) => ({ default: m.AlertBuilderPage })),
);

// Settings
const SettingsLayout = lazy(() =>
  import('@/app/pages/settings/layout').then((m) => ({ default: m.SettingsLayout })),
);

const AccountPage = lazy(() =>
  import('@/app/pages/settings/account/page').then((m) => ({ default: m.AccountPage })),
);

const OrganisationPage = lazy(() =>
  import('@/app/pages/settings/organisation/page').then((m) => ({ default: m.OrganisationPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    // Data counts as fresh for 30s, so moving between pages doesn't refetch everything each time.
    queries: { staleTime: 30_000 },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <ErrorBoundary>
          <BrowserRouter>
            <Routes>
              <Route element={<AuthLayout />}>
                <Route path="login" element={<LoginForm />} />
                <Route path="signup" element={<SignupForm />} />
                <Route path="accept-invitation" element={<AcceptInvitation />} />
                <Route path="check-email" element={<CheckEmailPage />} />
                <Route path="verify-email" element={<VerifyEmailPage />} />
                <Route path="forgot-password" element={<ForgotPasswordPage />} />
                <Route path="reset-password" element={<ResetPasswordPage />} />
                <Route path="delete-account" element={<DeleteAccountPage />} />
              </Route>

              <Route
                path="share/:token"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <SharedDashboardPage />
                  </Suspense>
                }
              />

              <Route element={<RequireAuth />}>
                <Route path="oauth/consent" element={<OAuthConsentPage />} />
                <Route path="organisation/setup" element={<OrganisationSetupPage />} />

                <Route element={<RequireOrganisation />}>
                  <Route element={<Layout />}>
                    <Route index element={<Navigate to="/dashboard" replace />} />

                    {/* Dashboards */}
                    <Route
                      path="dashboard"
                      element={<RequirePermission permissions={{ dashboard: ['read'] }} />}
                    >
                      <Route index element={<DashboardsListPage />} />
                    </Route>

                    {/* Devices, locations */}
                    <Route path="devices" element={<RequirePermission permissions={{ device: ['read'] }} />}>
                      <Route index element={<DevicesListPage />} />
                      <Route path=":deviceId" element={<DeviceDetailPage />} />
                    </Route>

                    <Route
                      path="locations"
                      element={<RequirePermission permissions={{ location: ['read'] }} />}
                    >
                      <Route index element={<LocationsTreePage />} />
                      <Route path=":locationId" element={<LocationDetailPage />} />
                    </Route>

                    {/* Templates */}
                    <Route
                      path="templates"
                      element={<RequirePermission permissions={{ template: ['read'] }} />}
                    >
                      <Route index element={<TemplatesListPage />} />
                      <Route path=":templateId" element={<TemplateDetailPage />} />
                    </Route>

                    <Route element={<RequirePermission permissions={{ context: ['read'] }} />}>
                      <Route path="job-cards" element={<JobCardsPage />} />
                    </Route>

                    <Route element={<RequirePermission permissions={{ production: ['read'] }} />}>
                      <Route path="shifts-and-lists" element={<ShiftsAndListsPage />} />
                      <Route path="production-setup" element={<Navigate to="/shifts-and-lists" replace />} />
                    </Route>

                    {/* Reports, alerts */}
                    <Route path="reports" element={<RequirePermission permissions={{ report: ['read'] }} />}>
                      <Route index element={<ReportsListPage />} />
                      <Route path="new" element={<ReportBuilderPage />} />
                      <Route path=":reportId" element={<ReportBuilderPage />} />
                    </Route>

                    <Route path="alerts" element={<RequirePermission permissions={{ alert: ['read'] }} />}>
                      <Route index element={<AlertsListPage />} />
                      <Route path="new" element={<AlertBuilderPage />} />
                      <Route path=":alertId" element={<AlertBuilderPage />} />
                    </Route>

                    {/* Settings */}
                    <Route path="settings" element={<SettingsLayout />}>
                      <Route index element={<Navigate to="account" replace />} />
                      <Route path="account" element={<AccountPage />} />
                      <Route path="profile" element={<Navigate to="/settings/account" replace />} />
                      <Route path="general" element={<Navigate to="/settings/organisation" replace />} />
                      <Route path="shifts" element={<Navigate to="/shifts-and-lists" replace />} />
                      <Route path="integrations" element={<Navigate to="/settings/account" replace />} />
                      <Route path="members" element={<Navigate to="/settings/organisation" replace />} />
                      <Route path="stop-reasons" element={<Navigate to="/shifts-and-lists" replace />} />
                      <Route path="context-keys" element={<Navigate to="/templates" replace />} />
                      <Route element={<RequirePermission permissions={{ settings: ['read'] }} />}>
                        <Route path="organisation" element={<OrganisationPage />} />
                      </Route>
                    </Route>
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>

            <CookieBanner />
          </BrowserRouter>
        </ErrorBoundary>

        <Toaster />
      </MotionConfig>
    </QueryClientProvider>
  );
}

export default App;
