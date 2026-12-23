import { MAX_REPORT_RECIPIENTS, type RecipientKind } from '@vizibble/shared/reports';
import { useState } from 'react';

import { useFetchMembers } from '@/app/pages/(organisation)/members/hooks/use-member-queries';
import type { ReportBuilder } from '@/app/pages/reports/builder/hooks/use-report-builder';
import { EmailChipsField } from '@/app/shared/components/builder/email-chips-field';
import { Button } from '@/app/shared/components/ui/button';

type Recipients = ReportBuilder['draft']['recipients'];

const FIELD_LABELS: Record<RecipientKind, string> = { to: 'To', cc: 'Cc', bcc: 'Bcc' };

const SUGGESTIONS_ID = 'report-recipient-suggestions';

type RecipientsPanelProps = Pick<ReportBuilder, 'draft' | 'dispatch' | 'errorOf'>;

export function RecipientsPanel({ draft, dispatch, errorOf }: RecipientsPanelProps) {
  const { data: members = [] } = useFetchMembers();

  const has = (kind: RecipientKind) => draft.recipients.some((recipient) => recipient.kind === kind);

  const [showCc, setShowCc] = useState(() => has('cc'));

  const [showBcc, setShowBcc] = useState(() => has('bcc'));

  const added = new Set(draft.recipients.map((recipient) => recipient.email));

  const suggestions = members.filter((member) => !added.has(member.user.email.toLowerCase()));

  const emailsOf = (kind: RecipientKind) =>
    draft.recipients.filter((recipient) => recipient.kind === kind).map((recipient) => recipient.email);

  // Each field edits its own kind; the other kinds' addresses count as taken.
  const fieldFor = (kind: RecipientKind) => (
    <EmailChipsField
      key={kind}
      id={`recipients-${kind}`}
      label={FIELD_LABELS[kind]}
      required={kind === 'to'}
      error={kind === 'to' ? errorOf('recipients') : undefined}
      value={emailsOf(kind)}
      taken={
        new Set(
          draft.recipients.filter((recipient) => recipient.kind !== kind).map((recipient) => recipient.email),
        )
      }
      max={MAX_REPORT_RECIPIENTS}
      suggestionsId={SUGGESTIONS_ID}
      onChange={(emails) => {
        const others: Recipients = draft.recipients.filter((recipient) => recipient.kind !== kind);

        dispatch({
          type: 'patch',
          patch: { recipients: [...others, ...emails.map((email) => ({ email, kind }))] },
        });
      }}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Teammates are the usual recipients, so their addresses autocomplete. */}
      <datalist id={SUGGESTIONS_ID}>
        {suggestions.map((member) => (
          <option key={member.user.email} value={member.user.email} label={member.user.name} />
        ))}
      </datalist>

      {fieldFor('to')}
      {(showCc || has('cc')) && fieldFor('cc')}
      {(showBcc || has('bcc')) && fieldFor('bcc')}

      <div className="flex gap-4">
        {!showCc && !has('cc') && (
          <Button type="button" variant="link" className="h-auto p-0" onClick={() => setShowCc(true)}>
            + Cc
          </Button>
        )}
        {!showBcc && !has('bcc') && (
          <Button type="button" variant="link" className="h-auto p-0" onClick={() => setShowBcc(true)}>
            + Bcc
          </Button>
        )}
      </div>

      <p className="text-muted-foreground text-sm">
        {draft.recipients.length} of {MAX_REPORT_RECIPIENTS} recipients
      </p>
    </div>
  );
}
