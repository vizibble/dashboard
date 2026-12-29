import { SUPPORT_EMAIL } from '@vizibble/shared/legal';
import { Link } from 'react-router-dom';

import { Button } from '@/app/shared/components/ui/button';

/** Public page linked from the Google Play listing, which requires one for account deletion. */
export function DeleteAccountPage() {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Delete your Vizibble account</h1>
      <div className="text-muted-foreground space-y-4 text-sm leading-6">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Log in to Vizibble on the web or in the mobile app.</li>
          <li>Open your account page.</li>
          <li>Choose Delete account and confirm.</li>
        </ol>
        <p>
          Can&apos;t log in, or want your organisation closed too? Email{' '}
          <a className="text-foreground underline underline-offset-4" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>{' '}
          from the address on your account.
        </p>
        <div>
          <h2 className="text-foreground font-medium">Deleted straight away</h2>
          <p>
            Your name, email, profile photo, password, log-ins, organisation memberships, connected assistants
            and phone notifications.
          </p>
        </div>
        <div>
          <h2 className="text-foreground font-medium">Kept</h2>
          <p>
            Data that belongs to your organisation, such as devices, readings, dashboards and reports. If a
            report or alert is sent to your email address, the address stays there until your organisation
            removes it.
          </p>
        </div>
      </div>
      <Button asChild className="w-full">
        <Link to="/settings/account">Go to my account</Link>
      </Button>
    </section>
  );
}
