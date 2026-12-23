import '../../global.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { authClient } from '@/features/auth/client';
import { RootErrorBoundary } from '@/shared/components/root-error-boundary';
import { OrganisationProvider } from '@/shared/context/organisation-context';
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
  const { data: session } = authClient.useSession();

  const router = useRouter();

  const segments = useSegments();

  const colorScheme = useColorScheme();

  useEffect(() => {
    const isOnLogin = segments[0] === 'login';

    if (session && isOnLogin) {
      router.replace('/(tabs)');
    } else if (!session && !isOnLogin) {
      router.replace('/login');
    }
  }, [router, segments, session]);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colorScheme === 'dark' ? colors.backgroundDark : colors.mist },
        }}
      />
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
