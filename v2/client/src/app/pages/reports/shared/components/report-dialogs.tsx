import { useSession } from '@/app/pages/(auth)/shared/hooks/use-session';
import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { RunHistoryDialog } from '@/app/pages/reports/shared/components/run-history-dialog';
import { useReportDialogs } from '@/app/pages/reports/shared/hooks/use-report-actions';
import {
  useDeleteReport,
  useSendReport,
  useSendTestReport,
} from '@/app/pages/reports/shared/hooks/use-report-mutations';
import type { ReportSummary } from '@/app/pages/reports/shared/types';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';
import { pluralise } from '@/app/shared/utils/pluralise';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

/** Every dialog a report can open. The URL says which one, for which report. */
export function ReportDialogs({ reports }: { reports: DialogReport[] }) {
  const { action, targetId, closeDialog } = useReportDialogs();

  const report = reports.find((candidate) => candidate.id === targetId);

  return (
    <>
      <DeleteReportDialog report={action === 'delete' ? report : undefined} onClose={closeDialog} />
      <SendReportDialog report={action === 'send' ? report : undefined} onClose={closeDialog} />
      <TestReportDialog report={action === 'test' ? report : undefined} onClose={closeDialog} />
      <RunHistoryDialog report={action === 'history' ? report : undefined} onClose={closeDialog} />
    </>
  );
}

export type DialogReport = Pick<ReportSummary, 'id' | 'name' | 'recipients'>;

export type DialogProps = { report: DialogReport | undefined; onClose: () => void };

export function DeleteReportDialog({ report, onClose }: DialogProps) {
  const { organisation } = useOrganisationContext();

  const navigate = useNavigate();

  const { mutateAsync: remove, isPending } = useDeleteReport(organisation.id);

  const handleDelete = async () => {
    if (!report) {
      return;
    }
    try {
      await remove(report.id);
      onClose();
      toast({
        variant: 'success',
        title: 'Report deleted',
        description: `"${report.name}" won't be sent again.`,
      });
      void navigate('/reports', { replace: true });
    } catch (cause) {
      toast({
        variant: 'destructive',
        title: "Couldn't delete report",
        description: getErrorMessage(cause),
      });
    }
  };

  return (
    <ConfirmDialog
      open={Boolean(report)}
      onClose={onClose}
      onConfirm={() => void handleDelete()}
      title="Delete report?"
      description={`"${report?.name}" and its delivery history will be deleted. Emails already sent are not affected.`}
      confirmLabel="Delete report"
      destructive
      isPending={isPending}
    />
  );
}

export function SendReportDialog({ report, onClose }: DialogProps) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: send, isPending } = useSendReport(organisation.id);

  const count = report?.recipients.length ?? 0;

  const handleSend = async () => {
    if (!report) {
      return;
    }
    try {
      await send(report.id);
      onClose();
      toast({
        variant: 'success',
        title: 'Report on its way',
        description: 'It is being prepared with fresh data. Track its progress in delivery history.',
      });
    } catch (cause) {
      toast({ variant: 'destructive', title: "Couldn't send report", description: getErrorMessage(cause) });
    }
  };

  return (
    <ConfirmDialog
      open={Boolean(report)}
      onClose={onClose}
      onConfirm={() => void handleSend()}
      title="Send report now?"
      description={`"${report?.name}" will be emailed to ${pluralise(count, 'person', 'people')} with data for its usual period. Its schedule won't change.`}
      confirmLabel="Send now"
      isPending={isPending}
    />
  );
}

export function TestReportDialog({ report, onClose }: DialogProps) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: sendTest, isPending } = useSendTestReport(organisation.id);

  const session = useSession();

  const ownEmail = session.status === 'signed-in' ? session.email : '';

  // Starts as the user's own address; typing replaces it.
  const [typed, setTyped] = useState<string | null>(null);

  const email = typed ?? ownEmail;

  const [missing, setMissing] = useState(false);

  const close = () => {
    setTyped(null);
    setMissing(false);
    onClose();
  };

  const handleSend = async () => {
    if (!report) {
      return;
    }
    if (!email.trim()) {
      setMissing(true);

      return;
    }
    try {
      await sendTest({ reportId: report.id, email: email.trim() });
      close();
      toast({
        variant: 'success',
        title: 'Test email on its way',
        description: `Sent to ${email.trim()}.`,
      });
    } catch (cause) {
      toast({ variant: 'destructive', title: "Couldn't send test", description: getErrorMessage(cause) });
    }
  };

  return (
    <ConfirmDialog
      open={Boolean(report)}
      onClose={close}
      onConfirm={() => void handleSend()}
      title="Send a test email"
      description="Has [Test] in the subject. Uses the saved version."
      confirmLabel="Send test"
      isPending={isPending}
    >
      <Field>
        <FieldLabel htmlFor="test-email" required>
          Send to
        </FieldLabel>
        <Input
          id="test-email"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the dialog opens for this one field.
          autoFocus
          aria-invalid={missing && !email.trim()}
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(event) => setTyped(event.target.value)}
        />
        <FieldError>{missing && !email.trim() ? 'Enter an email address.' : null}</FieldError>
      </Field>
    </ConfirmDialog>
  );
}
