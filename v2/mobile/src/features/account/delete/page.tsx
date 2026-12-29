import { useQuery } from '@tanstack/react-query';
import { deleteAccountMessage } from '@vizibble/shared/auth';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authClient } from '@/features/auth/client';
import { Button } from '@/shared/components/ui/button';
import { Card } from '@/shared/components/ui/card';
import { ScreenHeader } from '@/shared/components/ui/screen-header';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { TextField } from '@/shared/components/ui/text-field';
import { useToast } from '@/shared/hooks/use-toast';
import { clearMobileCache } from '@/shared/lib/offline-cache';

export function DeleteAccountPage() {
  const insets = useSafeAreaInsets();

  const toast = useToast();

  const [password, setPassword] = useState('');

  const [errorMessage, setErrorMessage] = useState<string>();

  const [isDeleting, setIsDeleting] = useState(false);

  // People who only use Google have no password to confirm with.
  const hasPassword = useQuery({
    queryKey: ['account', 'has-password'],
    queryFn: async () => {
      const { data } = await authClient.listAccounts();

      if (!data) {
        throw new Error("Couldn't load your account.");
      }

      return data.some((account) => account.providerId === 'credential');
    },
  });

  const deleteAccount = async () => {
    setErrorMessage(undefined);
    setIsDeleting(true);
    try {
      const { error } = await authClient.deleteUser(password ? { password } : {});

      if (error) {
        setErrorMessage(deleteAccountMessage(error.code));

        return;
      }
      // The session is gone, so the root layout returns to the login screen.
      clearMobileCache();
      toast.success('Account deleted');
    } catch {
      setErrorMessage('Check your connection and try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const form = () => {
    if (hasPassword.isPending) {
      return <LoadingState label="Loading…" />;
    }
    if (hasPassword.isError) {
      return <EmptyState onRetry={() => void hasPassword.refetch()} title="Couldn't load your account" />;
    }

    return (
      <Card className="gap-5 p-5">
        <Text className="text-base leading-6 text-slate-600">
          You will lose access to every organisation you belong to. Your organisation&apos;s data stays. This
          can&apos;t be undone.
        </Text>
        {hasPassword.data ? (
          <TextField
            autoCapitalize="none"
            autoComplete="current-password"
            label="Password"
            onChangeText={setPassword}
            secureTextEntry
            textContentType="password"
            value={password}
          />
        ) : null}
        {errorMessage ? (
          <Text accessibilityLiveRegion="polite" className="text-sm text-rose-700">
            {errorMessage}
          </Text>
        ) : null}
        <Button
          disabled={hasPassword.data ? !password : false}
          label="Delete account"
          loading={isDeleting}
          onPress={() => void deleteAccount()}
          variant="destructive"
        />
      </Card>
    );
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-mist">
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 28,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader back title="Delete account" />
        <View>{form()}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
