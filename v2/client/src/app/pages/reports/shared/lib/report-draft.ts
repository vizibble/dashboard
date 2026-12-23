import {
  DEFAULT_PERIOD_BY_FREQUENCY,
  saveReportSchema,
  type ReportFrequency,
} from '@vizibble/shared/reports';

import type { ReportDetail, ReportInput } from '@/app/pages/reports/shared/types';

/** A report being edited in the builder. */
export type ReportDraft = Omit<Required<ReportInput>, 'recipients'> & {
  recipients: { email: string; kind: 'to' | 'cc' | 'bcc' }[];
};

/** A new report starts empty: the builder asks for everything it needs. */
export function emptyDraft(): ReportDraft {
  return {
    name: '',
    subject: '{{report_name}}: {{period}}',
    dashboard_id: '',
    message: null,
    enabled: true,
    frequency: 'daily',
    send_time: '08:00',
    weekdays: [1],
    day_of_month: 1,
    period: DEFAULT_PERIOD_BY_FREQUENCY.daily,
    recipients: [],
  };
}

/** Editable draft of a saved report. */
export function draftFromReport(report: ReportDetail): ReportDraft {
  return {
    name: report.name,
    subject: report.subject,
    dashboard_id: report.dashboard_id,
    message: report.message,
    enabled: report.enabled,
    frequency: report.frequency,
    send_time: report.send_time,
    weekdays: report.weekdays.length > 0 ? report.weekdays : [1],
    day_of_month: report.day_of_month ?? 1,
    period: report.period,
    recipients: report.recipients,
  };
}

/** Changing how often a report goes out also moves its period to the matching default. */
function withFrequency(draft: ReportDraft, frequency: ReportFrequency): ReportDraft {
  const periodWasDefault = draft.period === DEFAULT_PERIOD_BY_FREQUENCY[draft.frequency];

  return {
    ...draft,
    frequency,
    period: periodWasDefault ? DEFAULT_PERIOD_BY_FREQUENCY[frequency] : draft.period,
  };
}

/** Request body for saving a draft. Weekdays and day of month are kept only where they apply. */
export function toReportInput(draft: ReportDraft): ReportInput {
  return {
    ...draft,
    message: draft.message?.trim() || null,
    weekdays: draft.frequency === 'weekly' ? draft.weekdays : [],
    day_of_month: draft.frequency === 'monthly' ? draft.day_of_month : null,
  };
}

/** The draft as the preview endpoint accepts it. */
export function previewInput(draft: ReportDraft): ReportInput {
  const input = toReportInput(draft);

  const name = draft.name.trim() || 'Untitled report';

  return {
    ...input,
    name,
    subject: draft.subject.trim() || name,
    weekdays: draft.frequency === 'weekly' && (input.weekdays ?? []).length === 0 ? [1] : input.weekdays,
    recipients: [],
  };
}

/** The builder's sections, in tab order. Every field belongs to exactly one. */
export const BUILDER_SECTIONS = ['setup', 'recipients', 'schedule'] as const;

/** A section of the report builder. */
export type BuilderSection = (typeof BUILDER_SECTIONS)[number];

const SECTION_OF_FIELD: Record<string, BuilderSection> = {
  name: 'setup',
  subject: 'setup',
  dashboard_id: 'setup',
  message: 'setup',
  recipients: 'recipients',
};

/** A problem that blocks saving, tied to the section where it is fixed. */
export type DraftIssue = { section: BuilderSection; field: string; message: string };

/** Everything that blocks saving, in tab order, so each section can show what it still needs. */
export function draftIssues(draft: ReportDraft): DraftIssue[] {
  const result = saveReportSchema.safeParse(toReportInput(draft));

  if (result.success) {
    return [];
  }

  return result.error.issues
    .map((issue) => {
      const field = String(issue.path[0] ?? '');

      const message = field === 'dashboard_id' ? 'Choose a dashboard' : issue.message;

      return { section: SECTION_OF_FIELD[field] ?? 'schedule', field, message };
    })
    .sort((a, b) => BUILDER_SECTIONS.indexOf(a.section) - BUILDER_SECTIONS.indexOf(b.section));
}

type DraftAction =
  | { type: 'reset'; draft: ReportDraft }
  | { type: 'patch'; patch: Partial<ReportDraft> }
  | { type: 'set-frequency'; frequency: ReportFrequency };

/** Applies a builder edit to the draft. */
export function draftReducer(draft: ReportDraft, action: DraftAction): ReportDraft {
  switch (action.type) {
    case 'reset':
      return action.draft;
    case 'patch':
      return { ...draft, ...action.patch };
    case 'set-frequency':
      return withFrequency(draft, action.frequency);
  }
}
