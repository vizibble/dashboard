import { loginSchema } from '@vizibble/shared/auth';
import { router, type RelativePathString } from 'expo-router';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import logo from '../../../../assets/images/logo.png';

import { Button } from '@/shared/components/ui/button';
import { TextField } from '@/shared/components/ui/text-field';
import { useToast } from '@/shared/hooks/use-toast';
import { authClient } from '../client';

export function LoginPage() {
  const [email, setEmail] = useState('');

  const [password, setPassword] = useState('');

  const [errorMessage, setErrorMessage] = useState<string>();

  const [isSubmitting, setIsSubmitting] = useState(false);

  const toast = useToast();

  const onSubmit = async () => {
    setErrorMessage(undefined);
    const input = loginSchema.safeParse({ email, password });

    if (!input.success) {
      setErrorMessage(input.error.issues[0]?.message ?? 'Check your email and password.');

      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authClient.signIn.email(input.data);

      if (result.error) {
        const message =
          result.error.code === 'EMAIL_NOT_VERIFIED'
            ? 'Verify your email from the link we sent, then sign in again.'
            : 'Could not sign in. Check your details and try again.';

        toast.error('Sign-in failed', message);

        return;
      }

      toast.success('Welcome back');
    } catch {
      toast.error("Can't reach Vizibble", 'Check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-mist dark:bg-slate-950"
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="w-full max-w-[420px] self-center">
          <View className="mb-8 items-center gap-3">
            <Image accessibilityIgnoresInvertColors className="size-16 rounded-2xl" source={logo} />
            <Text className="text-xl font-bold tracking-tight text-ink dark:text-slate-100">Vizibble</Text>
          </View>
          <View className="gap-5 rounded-3xl bg-white p-6 dark:bg-slate-900">
            <View className="gap-1">
              <Text className="text-2xl font-bold text-ink dark:text-slate-100">Welcome back</Text>
              <Text className="text-base text-slate-500 dark:text-slate-400">Sign in to your account</Text>
            </View>
            <TextField
              autoCapitalize="none"
              autoComplete="email"
              error={errorMessage?.includes('email') ? errorMessage : undefined}
              keyboardType="email-address"
              label="Email"
              onChangeText={setEmail}
              placeholder="you@example.com"
              returnKeyType="next"
              textContentType="emailAddress"
              value={email}
            />
            <TextField
              autoComplete="current-password"
              error={errorMessage?.includes('Password') ? errorMessage : undefined}
              label="Password"
              onChangeText={setPassword}
              onSubmitEditing={() => void onSubmit()}
              placeholder="Your password"
              returnKeyType="go"
              secureTextEntry
              textContentType="password"
              value={password}
            />
            {errorMessage && !errorMessage.includes('email') && !errorMessage.includes('Password') ? (
              <Text
                accessibilityLiveRegion="polite"
                className="-mt-2 text-sm text-rose-700 dark:text-rose-400"
              >
                {errorMessage}
              </Text>
            ) : null}
            <Button label="Sign in" loading={isSubmitting} onPress={() => void onSubmit()} />
            <Button
              label="Forgot password?"
              onPress={() => router.push('/forgot-password' as RelativePathString)}
              variant="ghost"
            />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
