import { useState } from 'react';

import { PasswordInput } from '@/app/pages/(auth)/shared/components/password-input';
import { useDeleteAccount, useHasPassword } from '@/app/pages/settings/account/hooks/use-delete-account';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { Button } from '@/app/shared/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

export function DeleteAccountSection() {
  const [open, setOpen] = useState(false);

  const [password, setPassword] = useState('');

  const hasPassword = useHasPassword(open);

  const { mutate, reset, error, isPending, isSuccess } = useDeleteAccount();

  const close = () => {
    setOpen(false);
    setPassword('');
    reset();
  };

  const loadError = hasPassword.isError ? "Couldn't load your account. Close this and try again." : undefined;

  return (
    <FormView>
      <FormSection
        title="Delete account"
        description="Permanently deletes your account. Your organisation's data stays."
        columns={1}
        actions={
          <Button size="sm" variant="destructive" onClick={() => setOpen(true)}>
            Delete account
          </Button>
        }
      >
        {null}
      </FormSection>
      <ConfirmDialog
        open={open}
        onClose={close}
        onConfirm={() => mutate(password)}
        title="Delete your account?"
        description="You will lose access to every organisation you belong to. This can't be undone."
        confirmLabel="Delete account"
        destructive
        isPending={isPending || isSuccess}
        confirmDisabled={hasPassword.data === undefined || (hasPassword.data && !password)}
      >
        {hasPassword.data && (
          <Field>
            <FieldLabel htmlFor="delete-account-password" required>
              Password
            </FieldLabel>
            <PasswordInput
              id="delete-account-password"
              autoComplete="current-password"
              value={password}
              disabled={isPending}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
        )}
        <FieldError>
          {error ? getErrorMessage(error, "Couldn't delete your account. Try again.") : loadError}
        </FieldError>
      </ConfirmDialog>
    </FormView>
  );
}
