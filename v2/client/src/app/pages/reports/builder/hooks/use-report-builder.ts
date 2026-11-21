import { useMemo, useReducer, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useDebouncedValue } from '@/app/shared/hooks/use-debounced-value';
import { useLeaveGuard } from '@/app/shared/hooks/use-leave-guard';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import {
  useCreateReport,
  useSendTestReport,
  useUpdateReport,
} from '@/app/pages/reports/shared/hooks/use-report-mutations';
import { useReportPreview } from '@/app/pages/reports/shared/hooks/use-report-queries';
import {
  blockIssue,
  draftIssues,
  draftReducer,
  previewInput,
  toReportInput,
  type BuilderSection,
  type DraftIssue,
  type ReportDraft,
} from '@/app/pages/reports/shared/lib/report-draft';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/error-message';

const PREVIEW_DELAY_MS = 700;

/** Where to put the cursor when a save is blocked by a problem in that section. */
const FOCUS_TARGET: Record<BuilderSection, string> = {
  setup: 'report-name',
  content: 'section-content',
  schedule: 'report-frequency',
  recipients: 'recipients-to',
  design: 'brand-color',
};

/**
 * Owns the report being edited: the draft, the open sections and block, saving, test sends and
 * the live preview. `reportId` is undefined for a new report.
 */
export function useReportBuilder(initialDraft: ReportDraft, reportId: string | undefined) {
  const { organisation } = useOrganisationContext();

  const navigate = useNavigate();

  const [draft, dispatch] = useReducer(draftReducer, initialDraft);

  const [savedInput, setSavedInput] = useState(() => JSON.stringify(toReportInput(initialDraft)));

  // Sections open and close independently; any mix, including none, can be open.
  const [openSections, setOpenSections] = useState<ReadonlySet<BuilderSection>>(() => new Set(['setup']));

  // The latest section brought into view on purpose (a blocked save or a preview click).
  const [revealed, setRevealed] = useState<{ section: BuilderSection; at: number } | null>(null);

  const toggleSection = (section: BuilderSection) =>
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
  const revealSection = (section: BuilderSection, closing?: BuilderSection) => {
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

  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const { mutateAsync: create, isPending: isCreating } = useCreateReport(organisation.id);

  const { mutateAsync: update, isPending: isUpdating } = useUpdateReport(organisation.id);

  const { mutateAsync: sendTest, isPending: isSendingTest } = useSendTestReport(organisation.id);

  const isDirty = JSON.stringify(toReportInput(draft)) !== savedInput;

  const leaveGuard = useLeaveGuard(isDirty);

  const issues = useMemo(() => draftIssues(draft), [draft]);

  const preview = useMemo(() => previewInput(draft), [draft]);

  const settledPreview = useDebouncedValue(preview, PREVIEW_DELAY_MS);

  const {
    data: rendered,
    isPending: isPreviewPending,
    isFetching: isPreviewFetching,
    isError: isPreviewError,
    error: previewError,
    refetch: refetchPreview,
  } = useReportPreview(organisation.id, settledPreview);

  /** Opens the section with the problem and puts the cursor where it needs fixing. */
  const showIssue = (issue: DraftIssue) => {
    revealSection(issue.section);
    if (issue.section === 'content') {
      const incomplete = draft.blocks.find((entry) => blockIssue(entry.block) !== null);

      setSelectedKey(incomplete?.key ?? null);
    }
    toast({ variant: 'destructive', title: "Can't save yet", description: issue.message });
    window.requestAnimationFrame(() => document.getElementById(FOCUS_TARGET[issue.section])?.focus());
  };

  /** Saves the report, optionally changing whether it runs. Returns its id, or null. */
  const save = async ({ enabled, quiet = false }: { enabled?: boolean; quiet?: boolean } = {}) => {
    const [issue] = issues;

    if (issue) {
      showIssue(issue);

      return null;
    }
    if (enabled !== undefined) {
      dispatch({ type: 'patch', patch: { enabled } });
    }
    const values = { ...toReportInput(draft), enabled: enabled ?? draft.enabled };

    try {
      const report = reportId ? await update({ reportId, values }) : await create(values);

      setSavedInput(JSON.stringify(values));
      if (!quiet) {
        const title = values.enabled ? 'Report saved' : 'Saved as draft';

        toast({
          variant: 'success',
          title,
          description: values.enabled
            ? undefined
            : "It won't send automatically until you turn the schedule on.",
        });
      }
      if (!reportId) {
        void navigate(`/reports/${report.id}`, { replace: true });
      }

      return report.id;
    } catch (cause) {
      toast({ variant: 'destructive', title: "Couldn't save report", description: getErrorMessage(cause) });

      return null;
    }
  };

  /** Tests use the saved report, so unsaved edits are saved first. */
  const sendTestToMe = async () => {
    const id = isDirty || !reportId ? await save({ quiet: true }) : reportId;

    if (!id) {
      return;
    }
    try {
      await sendTest({ reportId: id });
      toast({
        variant: 'success',
        title: 'Test email on its way',
        description: 'It goes to your account email with [Test] in the subject.',
      });
    } catch (cause) {
      toast({ variant: 'destructive', title: "Couldn't send test", description: getErrorMessage(cause) });
    }
  };

  // The preview leaves incomplete blocks out, so its block numbers skip them.
  const previewKeys = draft.blocks
    .filter((entry) => blockIssue(entry.block) === null)
    .map((entry) => entry.key);

  const selectFromPreview = (index: number) => {
    const key = previewKeys[index];

    if (key) {
      revealSection('content');
      setSelectedKey(key);
    }
  };

  const selectedBlock = draft.blocks.find((entry) => entry.key === selectedKey) ?? null;

  return {
    draft,
    dispatch,
    isDirty,
    issues,
    openSections,
    toggleSection,
    revealSection,
    revealed,
    save,
    isSaving: isCreating || isUpdating,
    sendTestToMe,
    isSendingTest,
    selectedBlock,
    select: setSelectedKey,
    selectFromPreview,
    selectedPreviewIndex: selectedKey ? previewKeys.indexOf(selectedKey) : -1,
    leaveGuard,
    preview: {
      rendered,
      isPending: isPreviewPending,
      isUpdating: isPreviewFetching || preview !== settledPreview,
      isError: isPreviewError,
      error: previewError,
      retry: () => void refetchPreview(),
    },
  };
}

/** The report builder screen state: the draft plus the save and test actions. */
export type ReportBuilder = ReturnType<typeof useReportBuilder>;
