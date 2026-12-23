import { loginSchema } from '@vizibble/shared/auth';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';

import { authClient } from '@/features/auth/client';
import { Button } from '@/shared/components/ui/button';
import { TextField } from '@/shared/components/ui/text-field';
import { useToast } from '@/shared/hooks/use-toast';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');

  const [errorMessage, setErrorMessage] = useState<string>();

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [sent, setSent] = useState(false);

  const toast = useToast();

  const submit = async () => {
    setErrorMessage(undefined);
    const result = loginSchema.shape.email.safeParse(email);

    if (!result.success) {
      setErrorMessage('Enter a valid email address');

      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authClient.requestPasswordReset({
        email: result.data,
        redirectTo: `${process.env.EXPO_PUBLIC_API_URL}/reset-password`,
      });

      if (response.error) {
        toast.error('Could not send reset email', 'Try again in a few minutes.');

        return;
      }
      setSent(true);
    } catch {
      toast.error("Can't reach Vizibble", 'Check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 justify-center bg-mist px-5 dark:bg-slate-950"
    >
      <View className="w-full max-w-[420px] self-center rounded-3xl bg-white p-6 dark:bg-slate-900">
        <Text className="text-2xl font-bold text-ink dark:text-slate-100">
          {sent ? 'Check your email' : 'Reset password'}
        </Text>
        <Text className="mb-8 mt-2 text-base text-slate-500 dark:text-slate-400">
          {sent
            ? 'If an account exists for this email, a password reset link is on its way.'
            : 'Enter your account email to receive a secure reset link.'}
        </Text>
        {!sent ? (
          <View className="gap-5">
            <TextField
              autoCapitalize="none"
              autoComplete="email"
              error={errorMessage}
              keyboardType="email-address"
              label="Email"
              onChangeText={setEmail}
              placeholder="you@example.com"
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
              textContentType="emailAddress"
              value={email}
            />
            <Button label="Send reset link" loading={isSubmitting} onPress={() => void submit()} />
          </View>
        ) : null}
        <Button
          className="mt-4"
          label="Back to sign in"
          onPress={() => router.replace('/login')}
          variant="secondary"
        />
      </View>
    </KeyboardAvoidingView>
  );
}
