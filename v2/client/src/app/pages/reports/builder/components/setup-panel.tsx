import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { VariableInput } from '@/app/pages/reports/builder/components/variable-input';
import type { ReportBuilder } from '@/app/pages/reports/builder/hooks/use-report-builder';
import { useReportDashboards } from '@/app/pages/reports/shared/hooks/use-report-queries';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { Textarea } from '@/app/shared/components/ui/textarea';

type SetupPanelProps = Pick<ReportBuilder, 'draft' | 'dispatch' | 'errorOf'>;

/** What the report is called, which dashboard it emails and an optional note. */
export function SetupPanel({ draft, dispatch, errorOf }: SetupPanelProps) {
  const { organisation } = useOrganisationContext();

  const { data: dashboards = [], isPending } = useReportDashboards(organisation.id);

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
          aria-invalid={Boolean(errorOf('name')) || undefined}
        />
        <FieldError>{errorOf('name')}</FieldError>
      </Field>

      <Field>
        <FieldLabel htmlFor="report-dashboard" required>
          Dashboard
        </FieldLabel>
        <Select value={draft.dashboard_id} onValueChange={(dashboard_id) => patch({ dashboard_id })}>
          <SelectTrigger
            id="report-dashboard"
            className="w-full"
            aria-invalid={Boolean(errorOf('dashboard_id')) || undefined}
          >
            <SelectValue placeholder={isPending ? 'Loading dashboards' : 'Choose a dashboard'} />
          </SelectTrigger>
          <SelectContent>
            {dashboards.map((dashboard) => (
              <SelectItem key={dashboard.id} value={dashboard.id}>
                {dashboard.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError>{errorOf('dashboard_id')}</FieldError>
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
          aria-invalid={Boolean(errorOf('subject')) || undefined}
        />
        <FieldError>{errorOf('subject')}</FieldError>
      </Field>

      <Field>
        <FieldLabel htmlFor="report-message">Message</FieldLabel>
        <Textarea
          id="report-message"
          rows={3}
          maxLength={2000}
          value={draft.message ?? ''}
          onChange={(event) => patch({ message: event.target.value || null })}
        />
      </Field>
    </div>
  );
}
