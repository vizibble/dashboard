import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { VariableInput } from '@/app/pages/reports/builder/components/fields/variable-input';
import type { ReportBuilder } from '@/app/pages/reports/builder/hooks/use-report-builder';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';

type SetupPanelProps = Pick<ReportBuilder, 'draft' | 'dispatch'> & {
  /** The period the latest preview covered, used to show resolved variables. */
  periodLabel: string | undefined;
};

/** What the report is called and how it shows up in the inbox: name, title, subject, sender. */
export function SetupPanel({ draft, dispatch }: SetupPanelProps) {
  const { organisation } = useOrganisationContext();

  const patch = (values: Partial<typeof draft>) => dispatch({ type: 'patch', patch: values });

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="report-name" required>
          Report name
        </FieldLabel>
        <Input
          id="report-name"
          value={draft.name}
          maxLength={160}
          placeholder="Daily summary"
          onChange={(event) => patch({ name: event.target.value })}
          aria-invalid={!draft.name.trim() || undefined}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="email-title" required>
          Email title
        </FieldLabel>
        <VariableInput
          id="email-title"
          value={draft.email_title}
          maxLength={160}
          placeholder="The heading readers see in the email"
          onChange={(value) => patch({ email_title: value })}
          aria-invalid={!draft.email_title.trim() || undefined}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="report-subject" required>
          Subject line
        </FieldLabel>
        <VariableInput
          id="report-subject"
          value={draft.subject}
          maxLength={200}
          onChange={(subject) => patch({ subject })}
          aria-invalid={!draft.subject.trim() || undefined}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="preview-text">Preview text</FieldLabel>
        <VariableInput
          id="preview-text"
          value={draft.preview_text ?? ''}
          maxLength={150}
          placeholder="Shown after the subject in most inboxes"
          onChange={(value) => patch({ preview_text: value || null })}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="sender-name">Sender name</FieldLabel>
        <Input
          id="sender-name"
          value={draft.sender_name ?? ''}
          maxLength={80}
          placeholder={`${organisation.name} reports`}
          onChange={(event) => patch({ sender_name: event.target.value || null })}
        />
      </Field>
    </div>
  );
}
