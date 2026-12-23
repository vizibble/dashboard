import { useMemo, useReducer, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useDebouncedValue } from '@/app/shared/hooks/use-debounced-value';
import { useLeaveGuard } from '@/app/shared/hooks/use-leave-guard';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useCreateReport, useUpdateReport } from '@/app/pages/reports/shared/hooks/use-report-mutations';
import { useReportPreview } from '@/app/pages/reports/shared/hooks/use-report-queries';
import {
  draftIssues,
  draftReducer,
  previewInput,
  toReportInput,
  type BuilderSection,
  type DraftIssue,
  type ReportDraft,
} from '@/app/pages/reports/shared/lib/report-draft';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

const PREVIEW_DELAY_MS = 700;

/** Where to put the cursor when a save is blocked, by the field that needs fixing. */
const FIELD_FOCUS: Record<string, string> = {
  name: 'report-name',
  subject: 'report-subject',
  weekdays: 'report-weekdays',
  dashboard_id: 'report-dashboard',
};

const FOCUS_TARGET: Record<BuilderSection, string> = {
  setup: 'report-name',
  schedule: 'report-frequency',
  recipients: 'recipients-to',
};

/**
 * Owns the report being edited: the draft, the open sections, saving and
 * the live preview. `reportId` is undefined for a new report.
 */
export function useReportBuilder(initialDraft: ReportDraft, reportId: string | undefined) {
  const { organisation } = useOrganisationContext();

  const navigate = useNavigate();

  const [draft, dispatch] = useReducer(draftReducer, initialDraft);

  const [savedInput, setSavedInput] = useState(() => JSON.stringify(toReportInput(initialDraft)));

  // Sections open and close independently; any mix, including none, can be open.
  const [openSections, setOpenSections] = useState<ReadonlySet<BuilderSection>>(() => new Set(['setup']));

  // Field errors show only once a save has been tried.
  const [attempted, setAttempted] = useState(false);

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

  const { mutateAsync: create, isPending: isCreating } = useCreateReport(organisation.id);

  const { mutateAsync: update, isPending: isUpdating } = useUpdateReport(organisation.id);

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
    window.requestAnimationFrame(() =>
      document.getElementById(FIELD_FOCUS[issue.field] ?? FOCUS_TARGET[issue.section])?.focus(),
    );
  };

  /** The message for a field, once a save has been tried. */
  const errorOf = (field: string) =>
    attempted ? issues.find((issue) => issue.field === field)?.message : undefined;

  /** Saves the report. Returns its id, or null. */
  const save = async ({ quiet = false }: { quiet?: boolean } = {}) => {
    const [issue] = issues;

    setAttempted(true);
    if (issue) {
      showIssue(issue);

      return null;
    }
    const values = toReportInput(draft);

    try {
      const report = reportId ? await update({ reportId, values }) : await create(values);

      setSavedInput(JSON.stringify(values));
      if (!quiet) {
        toast({
          variant: 'success',
          title: reportId ? 'Report saved' : 'Report created',
          description: values.enabled ? undefined : "It won't send automatically until you resume it.",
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

  return {
    draft,
    dispatch,
    isDirty,
    issues,
    errorOf,
    openSections,
    toggleSection,
    revealSection,
    revealed,
    save,
    isSaving: isCreating || isUpdating,
    leaveGuard,
    preview: {
      rendered,
      // No dashboard yet means nothing to render, not a preview still loading.
      isPending: isPreviewPending && Boolean(settledPreview.dashboard_id),
      isUpdating: isPreviewFetching || preview !== settledPreview,
      isError: isPreviewError,
      error: previewError,
      retry: () => void refetchPreview(),
    },
  };
}

/** The report builder screen state: the draft plus the save and test actions. */
export type ReportBuilder = ReturnType<typeof useReportBuilder>;
