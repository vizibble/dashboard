import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useAlertMetrics } from '@/app/pages/alerts/builder/hooks/use-alert-metrics';
import {
  useCreateAlert,
  useSendTestAlert,
  useUpdateAlert,
} from '@/app/pages/alerts/shared/hooks/use-alert-mutations';
import { useAlertPreview } from '@/app/pages/alerts/shared/hooks/use-alert-queries';
import {
  alertIssues,
  previewInput,
  savedAlertInput,
  suggestAlertName,
  toAlertInput,
  withFrequency,
  type AlertDraft,
  type AlertIssue,
  type AlertSection,
} from '@/app/pages/alerts/shared/lib/alert-draft';
import type { AlertFrequency } from '@/app/pages/alerts/shared/types';
import { useDebouncedValue } from '@/app/shared/hooks/use-debounced-value';
import { useLeaveGuard } from '@/app/shared/hooks/use-leave-guard';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

const PREVIEW_DELAY_MS = 700;

/** Where to put the cursor when a save is blocked, by the field that needs fixing. */
const FOCUS_TARGET: Record<string, string> = {
  metric_key: 'alert-metric',
  threshold: 'alert-threshold',
  name: 'alert-name',
  recipients: 'alert-recipients',
};

const SECTION_FOCUS: Record<AlertSection, string> = {
  condition: 'alert-metric',
  recipients: 'alert-recipients',
};

/**
 * Owns the alert being edited: the draft, the open sections, saving, test sends and the live
 * check against current data. `alertId` is undefined for a new alert.
 */
export function useAlertBuilder(initialDraft: AlertDraft, alertId: string | undefined) {
  const { organisation } = useOrganisationContext();

  const navigate = useNavigate();

  const [draft, setDraft] = useState(initialDraft);

  const [savedInput, setSavedInput] = useState(() => JSON.stringify(toAlertInput(initialDraft)));

  // Sections open and close independently; any mix, including none, can be open.
  const [openSections, setOpenSections] = useState<ReadonlySet<AlertSection>>(() => new Set(['condition']));

  // Field errors show only once a save has been tried.
  const [attempted, setAttempted] = useState(false);

  // The latest section brought into view on purpose (Next or a blocked save).
  const [revealed, setRevealed] = useState<{ section: AlertSection; at: number } | null>(null);

  const { mutateAsync: create, isPending: isCreating } = useCreateAlert(organisation.id);

  const { mutateAsync: update, isPending: isUpdating } = useUpdateAlert(organisation.id);

  const { mutateAsync: sendTest, isPending: isSendingTest } = useSendTestAlert(organisation.id);

  const isDirty = JSON.stringify(toAlertInput(draft)) !== savedInput;

  const leaveGuard = useLeaveGuard(isDirty);

  const { data: metrics = [] } = useAlertMetrics(draft.sources);

  const suggestedName = suggestAlertName(
    draft,
    metrics.find((metric) => metric.key === draft.metric_key)?.label,
  );

  const issues = useMemo(() => alertIssues(draft), [draft]);

  const preview = useMemo(() => previewInput(draft, suggestedName), [draft, suggestedName]);

  const settledPreview = useDebouncedValue(preview, PREVIEW_DELAY_MS);

  const {
    data: checked,
    isFetching: isChecking,
    isError: isCheckError,
    error: checkError,
    refetch: recheck,
  } = useAlertPreview(organisation.id, settledPreview);

  const patch = (values: Partial<AlertDraft>) => setDraft((current) => ({ ...current, ...values }));

  const setFrequency = (frequency: AlertFrequency) =>
    setDraft((current) => withFrequency(current, frequency));

  const toggleSection = (section: AlertSection) =>
    setOpenSections((current) => {
      const next = new Set(current);

      if (next.has(section)) {
        next.delete(section);
      } else {
        next.add(section);
      }

      return next;
    });

  /** Opens a section and scrolls to it. `closing` is the card being left, for Next. */
  const revealSection = (section: AlertSection, closing?: AlertSection) => {
    setOpenSections((current) => {
      const next = new Set(current);

      if (closing) {
        next.delete(closing);
      }
      next.add(section);

      return next;
    });
    setRevealed({ section, at: Date.now() });
  };

  const showIssue = (issue: AlertIssue) => {
    revealSection(issue.section);
    window.requestAnimationFrame(() =>
      document.getElementById(FOCUS_TARGET[issue.field] ?? SECTION_FOCUS[issue.section])?.focus(),
    );
  };

  /** The message for a field, once a save has been tried. */
  const errorOf = (field: string) =>
    attempted ? issues.find((issue) => issue.field === field)?.message : undefined;

  /** Saves the alert. Returns its id, or null when something is missing or the save failed. */
  const save = async ({ quiet = false }: { quiet?: boolean } = {}) => {
    const [issue] = issues;

    setAttempted(true);
    if (issue) {
      showIssue(issue);

      return null;
    }
    const values = savedAlertInput(draft, suggestedName);

    try {
      const alert = alertId ? await update({ alertId, values }) : await create(values);

      setSavedInput(JSON.stringify(toAlertInput(draft)));
      if (!quiet) {
        toast({ variant: 'success', title: alertId ? 'Alert saved' : 'Alert created' });
      }
      if (!alertId) {
        void navigate(`/alerts/${alert.id}`, { replace: true });
      }

      return alert.id;
    } catch (cause) {
      toast({ variant: 'destructive', title: "Couldn't save alert", description: getErrorMessage(cause) });

      return null;
    }
  };

  /** Tests use the saved alert, so unsaved edits are saved first. */
  const sendTestToMe = async () => {
    const id = isDirty ? await save({ quiet: true }) : alertId;

    if (!id) {
      return;
    }
    try {
      await sendTest(id);
      toast({
        variant: 'success',
        title: 'Test email sent',
        description: 'Check your inbox for the [Test] alert.',
      });
    } catch (cause) {
      toast({ variant: 'destructive', title: "Couldn't send test", description: getErrorMessage(cause) });
    }
  };

  return {
    draft,
    patch,
    setFrequency,
    suggestedName,
    isDirty,
    issues,
    errorOf,
    openSections,
    toggleSection,
    revealSection,
    revealed,
    save,
    isSaving: isCreating || isUpdating,
    sendTestToMe,
    isSendingTest,
    leaveGuard,
    check: {
      result: checked,
      isReady: preview !== null,
      isChecking: isChecking || preview !== settledPreview,
      isError: isCheckError,
      error: checkError,
      retry: () => void recheck(),
    },
  };
}

/** The alert builder screen state: the draft plus the save and test actions. */
export type AlertBuilder = ReturnType<typeof useAlertBuilder>;
