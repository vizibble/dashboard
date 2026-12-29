import { CheckIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { authClient } from '@/app/pages/(auth)/client';
import { useOAuthClient } from '@/app/pages/(auth)/oauth-consent/hooks/use-oauth-client';
import { providerOf } from '@/app/pages/settings/account/components/ai-providers';
import { AiAssistantLogo } from '@/app/pages/settings/account/components/icons';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { LoadingState } from '@/app/shared/components/states/loading-state';
import { Button } from '@/app/shared/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/app/shared/components/ui/card';
import { friendlyMessage, getErrorMessage, UserMessageError } from '@/app/shared/utils/api/error-message';

/** What each permission means; view and change access have their own choice below. */
const SCOPE_TEXT: Record<string, string> = {
  openid: 'Know which Vizibble account is yours',
  profile: 'See your name and photo',
  email: 'See your email address',
  offline_access: 'Stay connected until you disconnect it',
};

const READ_SCOPE = 'vizibble:read';

const WRITE_SCOPE = 'vizibble:write';

type ConsentAction = 'allow' | 'deny';

const ACCESS_OPTIONS = [
  { write: false, title: 'View only', text: 'Answer questions about your data.' },
  {
    write: true,
    title: 'View and make changes',
    text: 'Also create, edit and delete, such as dashboards, reports, alerts and devices.',
  },
];

/** Where the answer is sent. An app picks its own name, so the address is what can be checked. */
function returnsTo(redirectUri: string | null) {
  try {
    const { hostname } = new URL(redirectUri ?? '');

    return ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ? 'an app on this computer' : hostname;
  } catch {
    return null;
  }
}

export function OAuthConsentPage() {
  const [searchParams] = useSearchParams();

  const clientId = searchParams.get('client_id') ?? '';

  const requestedScopes = (searchParams.get('scope') ?? '').split(/\s+/).filter(Boolean);

  const wantsWrite = requestedScopes.includes(WRITE_SCOPE);

  const readScopes = requestedScopes.filter((scope) => scope !== WRITE_SCOPE);

  const [allowWrite, setAllowWrite] = useState(false);

  const [submitting, setSubmitting] = useState<ConsentAction | null>(null);

  const [error, setError] = useState<string | null>(null);

  const { data: client, isPending, isError } = useOAuthClient(clientId);

  const respond = async (accept: boolean) => {
    if (submitting !== null) {
      return;
    }

    setSubmitting(accept ? 'allow' : 'deny');
    setError(null);

    try {
      const grantedScopes = allowWrite ? requestedScopes : readScopes;

      const result = await authClient.oauth2.consent({
        accept,
        scope: grantedScopes.join(' '),
      });

      if (result.error) {
        throw new UserMessageError(friendlyMessage(result.error.message, result.error.status));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Something went wrong. Please try connecting again.'));
      setSubmitting(null);
    }
  };

  if (!clientId) {
    return (
      <ErrorState
        variant="fullscreen"
        title="This request isn't valid"
        message="This request is incomplete. Go back to the app and try connecting again."
      />
    );
  }

  if (isPending) {
    return <LoadingState variant="fullscreen" label="Loading…" />;
  }

  if (isError || !client) {
    return (
      <ErrorState
        variant="fullscreen"
        title="Couldn't verify this app"
        message="This app isn't registered with Vizibble, or the request has expired."
      />
    );
  }

  const appName = client.client_name ?? 'Unknown app';

  const Logo = providerOf(appName)?.logo ?? AiAssistantLogo;

  const destination = returnsTo(searchParams.get('redirect_uri'));

  const otherScopes = readScopes.filter((scope) => scope !== READ_SCOPE);

  return (
    <main className="bg-app flex min-h-svh items-center justify-center px-4 py-10">
      <Card className="w-full max-w-110 gap-0">
        <CardHeader className="space-y-2 px-6 pt-6 pb-5">
          <Logo className="size-9" />
          <CardTitle className="text-xl font-semibold tracking-tight">
            Connect {appName} to Vizibble?
          </CardTitle>
          {destination && (
            <CardDescription>
              You will return to <span className="text-foreground font-medium">{destination}</span>
            </CardDescription>
          )}
        </CardHeader>

        <CardContent className="space-y-5 px-6 pb-5">
          {wantsWrite ? (
            <fieldset className="space-y-2" disabled={submitting !== null}>
              <legend className="mb-2 text-sm font-medium">What can it do?</legend>
              {ACCESS_OPTIONS.map((option) => (
                <label
                  key={option.title}
                  htmlFor={option.write ? 'access-change' : 'access-view'}
                  aria-label={option.title}
                  className="has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-ring/50 flex cursor-pointer items-start gap-3 rounded-xl border p-4 has-focus-visible:ring-[3px]"
                >
                  <input
                    type="radio"
                    id={option.write ? 'access-change' : 'access-view'}
                    name="access"
                    className="accent-primary mt-0.5 size-4 shrink-0 outline-none"
                    checked={allowWrite === option.write}
                    onChange={() => setAllowWrite(option.write)}
                  />
                  <span className="space-y-0.5">
                    <span className="block text-sm font-medium">{option.title}</span>
                    <span className="text-muted-foreground block text-sm">{option.text}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : (
            readScopes.includes(READ_SCOPE) && (
              <p className="text-sm">It can view your data, not change it.</p>
            )
          )}

          {otherScopes.length > 0 && (
            <div className="space-y-2 text-sm">
              <h2 className="font-medium">It can also</h2>
              <ul className="space-y-1.5">
                {otherScopes.map((scope) => (
                  <li key={scope} className="flex items-start gap-2">
                    <CheckIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {SCOPE_TEXT[scope] ?? `Other access: ${scope}`}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-muted-foreground text-sm">
            It never gets more than your own role allows. Disconnect any time in My account.
          </p>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-(--status-critical) bg-(--status-critical-bg) px-3 py-2.5 text-sm text-(--status-critical-fg)"
            >
              {error}
            </div>
          )}
        </CardContent>

        <CardFooter className="flex flex-col-reverse gap-2 px-6 pb-6 sm:flex-row sm:justify-end">
          <Button
            variant="ghost"
            className="w-full sm:w-auto"
            disabled={submitting !== null}
            loading={submitting === 'deny'}
            onClick={() => void respond(false)}
          >
            Don&apos;t allow
          </Button>
          <Button
            className="w-full sm:w-auto"
            disabled={submitting !== null}
            loading={submitting === 'allow'}
            onClick={() => void respond(true)}
          >
            Allow
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
