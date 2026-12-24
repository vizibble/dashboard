import { zodResolver } from '@hookform/resolvers/zod';
import { cn } from 'cn';
import type * as React from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';

import { GoogleSignInButton } from '@/app/pages/(auth)/shared/components/google-sign-in-button';
import { PasswordInput } from '@/app/pages/(auth)/shared/components/password-input';
import { useSignup } from '@/app/pages/(auth)/signup/hooks/use-signup';
import { signupSchema, type SignupInput } from '@/app/pages/(auth)/signup/schemas/signup-schema';
import { StatusBanner } from '@/app/shared/components/feedback/status-banner';
import { Spinner } from '@/app/shared/components/ui/spinner';
import { LEGAL_URLS } from '@/app/shared/utils/legal-links';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

export function SignupForm({ className, ...props }: React.ComponentProps<'form'>) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
    mode: 'onBlur',
  });

  const { onSubmit, submitError, setSubmitError, authQuery, callbackURL } = useSignup();

  return (
    <form
      className={cn('flex flex-col gap-6', className)}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      noValidate
      {...props}
    >
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
        <p className="text-muted-foreground text-sm">It takes less than a minute.</p>
      </div>

      {submitError && <StatusBanner variant="destructive">{submitError}</StatusBanner>}

      <GoogleSignInButton callbackURL={callbackURL} onError={setSubmitError} disabled={isSubmitting} />

      <div className="text-muted-foreground flex items-center gap-3 text-xs tracking-wider uppercase">
        <div className="border-border flex-1 border-t" />
        <span className="shrink-0">Or continue with email</span>
        <div className="border-border flex-1 border-t" />
      </div>

      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="name" required>
            Full name
          </FieldLabel>
          <Input
            id="name"
            type="text"
            placeholder="Jane Doe"
            autoComplete="name"
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'name-error' : undefined}
            {...register('name')}
          />
          {errors.name && (
            <FieldDescription id="name-error" role="alert" className="text-destructive">
              {errors.name.message}
            </FieldDescription>
          )}
        </Field>

        <Field>
          <FieldLabel htmlFor="email" required>
            Email
          </FieldLabel>
          <Input
            id="email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-error' : undefined}
            {...register('email')}
          />
          {errors.email && (
            <FieldDescription id="email-error" role="alert" className="text-destructive">
              {errors.email.message}
            </FieldDescription>
          )}
        </Field>

        <Field>
          <FieldLabel htmlFor="password" required>
            Password (8 or more characters)
          </FieldLabel>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : undefined}
            {...register('password')}
          />
          {errors.password && (
            <FieldDescription id="password-error" role="alert" className="text-destructive">
              {errors.password.message}
            </FieldDescription>
          )}
        </Field>

        <Field>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Spinner aria-hidden="true" />
                Creating account…
              </>
            ) : (
              'Create account'
            )}
          </Button>

          <p className="text-muted-foreground px-2 text-center text-[11px] leading-normal">
            By creating an account, you agree to our{' '}
            <a
              href={LEGAL_URLS.terms}
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground hover:text-foreground/80 underline underline-offset-2"
            >
              Terms of Service
            </a>{' '}
            and acknowledge our{' '}
            <a
              href={LEGAL_URLS.privacy}
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground hover:text-foreground/80 underline underline-offset-2"
            >
              Privacy Policy
            </a>
            .
          </p>

          <FieldDescription className="text-center">
            Already have an account?{' '}
            <Link
              to={`/login${authQuery ? `?${authQuery}` : ''}`}
              className="text-foreground hover:text-foreground/80 font-medium underline underline-offset-4 transition-colors"
            >
              Log in
            </Link>
          </FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}
