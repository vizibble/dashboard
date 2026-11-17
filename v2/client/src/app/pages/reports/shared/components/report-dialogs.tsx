import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { RunHistoryDialog } from '@/app/pages/reports/shared/components/run-history-dialog';
import { useReportDialogs } from '@/app/pages/reports/shared/hooks/use-report-actions';
import {
  useDeleteReport,
  useSendReport,
  useSendTestReport,
} from '@/app/pages/reports/shared/hooks/use-report-mutations';
import type { ReportSummary } from '@/app/pages/reports/shared/types';
import { ConfirmDialog } from '@/app/shared/components/confirm-dialog';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/error-message';
import { pluralise } from '@/app/shared/utils/pluralise';

type DialogReport = Pick<ReportSummary, 'id' | 'name' | 'recipients'>;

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

type DialogProps = { report: DialogReport | undefined; onClose: () => void };

function DeleteReportDialog({ report, onClose }: DialogProps) {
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
        title: 'Unable to delete report',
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

function SendReportDialog({ report, onClose }: DialogProps) {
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
      toast({ variant: 'destructive', title: 'Unable to send report', description: getErrorMessage(cause) });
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

function TestReportDialog({ report, onClose }: DialogProps) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: sendTest, isPending } = useSendTestReport(organisation.id);

  const [email, setEmail] = useState('');

  const close = () => {
    setEmail('');
    onClose();
  };

  const handleSend = async () => {
    if (!report) {
      return;
    }
    try {
      await sendTest({ reportId: report.id, email: email.trim() || undefined });
      close();
      toast({
        variant: 'success',
        title: 'Test email on its way',
        description: email.trim() ? `Sent to ${email.trim()}.` : 'Sent to your account email.',
      });
    } catch (cause) {
      toast({ variant: 'destructive', title: 'Unable to send test', description: getErrorMessage(cause) });
    }
  };

  return (
    <ConfirmDialog
      open={Boolean(report)}
      onClose={close}
      onConfirm={() => void handleSend()}
      title="Send a test email"
      description="Only you will get it. The subject starts with [Test], and it uses the saved version of the report."
      confirmLabel="Send test"
      isPending={isPending}
    >
      <Field>
        <FieldLabel htmlFor="test-email">Send to</FieldLabel>
        <Input
          id="test-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="Your account email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </Field>
    </ConfirmDialog>
  );
}
