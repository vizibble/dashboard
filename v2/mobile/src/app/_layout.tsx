import '../../global.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { authClient } from '@/features/auth/client';
import { OfflineBanner } from '@/shared/components/offline-banner';
import { RootErrorBoundary } from '@/shared/components/root-error-boundary';
import { OrganisationProvider } from '@/shared/context/organisation-context';
import { usePushNotifications } from '@/shared/hooks/use-notifications';
import { ToastProvider } from '@/shared/hooks/use-toast';
import { colors } from '@/shared/utils/theme';

export function ErrorBoundary(props: { error: Error; retry: () => void }) {
  return <RootErrorBoundary {...props} />;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <ToastProvider>
          <OrganisationProvider>
            <AuthenticatedLayout />
          </OrganisationProvider>
        </ToastProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

function AuthenticatedLayout() {
  const { data: session, isPending } = authClient.useSession();

  const router = useRouter();

  const segments = useSegments();

  usePushNotifications(Boolean(session));

  useEffect(() => {
    // Until the saved session is read, redirecting would lose the screen that was asked for.
    if (isPending) {
      return;
    }
    // The screens a signed-out person can use.
    const isPublic = segments[0] === 'login' || segments[0] === 'forgot-password';

    if (session && isPublic) {
      router.replace('/(tabs)');
    } else if (!session && !isPublic) {
      router.replace('/login');
    }
  }, [isPending, router, segments, session]);

  return (
    <ThemeProvider value={DefaultTheme}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.mist },
        }}
      />
      <OfflineBanner />
      <StatusBar style="dark" />
    </ThemeProvider>
  );
}
