import {
  DEFAULT_PERIOD_BY_FREQUENCY,
  reportBlockInputSchema,
  saveReportSchema,
  type ReportBlockType,
  type ReportFrequency,
} from '@vizibble/shared/reports';

import type {
  ReportBlock,
  ReportBlockSource,
  ReportDetail,
  ReportInput,
} from '@/app/pages/reports/shared/types';

/** A block being edited. `key` identifies it in the outline, even before it has a saved id. */
export type DraftBlock = { key: string; block: ReportBlock };

/** A report being edited in the builder. Each block carries a stable key so blocks can be reordered. */
export type ReportDraft = Omit<Required<ReportInput>, 'blocks' | 'recipients'> & {
  recipients: { email: string; kind: 'to' | 'cc' | 'bcc' }[];
  blocks: DraftBlock[];
};

const newKey = () => crypto.randomUUID();

function defaultBlock(type: ReportBlockType): ReportBlock {
  switch (type) {
    case 'heading':
      return { type, text: 'Section title', level: 2, align: 'left' };
    case 'text':
      return { type, html: '<p>Write a short summary for your readers.</p>' };
    case 'kpi':
      return { type, title: null, sources: [], items: [] };
    case 'chart':
      return {
        type,
        title: null,
        chart_type: 'line',
        metric_key: '',
        aggregation: 'avg',
        bucket_size: 'auto',
        split_by_device: false,
        color: null,
        show_data_table: false,
        decimals: null,
        sources: [],
      };
    case 'table':
      return { type, title: null, sources: [], items: [] };
    case 'device_status':
      return { type, title: 'Device status', show_devices: true, sources: [] };
    case 'button':
      return { type, text: 'Open dashboard', link_url: '', align: 'left' };
    case 'divider':
      return { type };
    case 'spacer':
      return { type, height: 24 };
  }
}

/** A new report block of the given type with a stable key. */
export function createBlock(type: ReportBlockType): DraftBlock {
  return { key: newKey(), block: defaultBlock(type) };
}

/** A new report starts empty: the builder asks for everything it needs. */
export function emptyDraft(): ReportDraft {
  return {
    name: '',
    subject: '{{report_name}}: {{period}}',
    email_title: '',
    preview_text: null,
    sender_name: null,
    enabled: true,
    frequency: 'daily',
    send_time: '08:00',
    weekdays: [1],
    day_of_month: 1,
    period: DEFAULT_PERIOD_BY_FREQUENCY.daily,
    brand_color: '#3fafd5',
    footer_text: null,
    recipients: [],
    blocks: [],
  };
}

/** Editable draft of a saved report. */
export function draftFromReport(report: ReportDetail): ReportDraft {
  return {
    name: report.name,
    subject: report.subject,
    email_title: report.email_title,
    preview_text: report.preview_text,
    sender_name: report.sender_name,
    enabled: report.enabled,
    frequency: report.frequency,
    send_time: report.send_time,
    weekdays: report.weekdays.length > 0 ? report.weekdays : [1],
    day_of_month: report.day_of_month ?? 1,
    period: report.period,
    brand_color: report.brand_color,
    footer_text: report.footer_text,
    recipients: report.recipients,
    blocks: report.blocks.map(({ id, ...block }) => ({ key: id, block })),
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

/**
 * Request body for saving a draft. Weekdays and day of month are kept only for the frequencies that use
 * them.
 */
export function toReportInput(draft: ReportDraft): ReportInput {
  return {
    ...draft,
    weekdays: draft.frequency === 'weekly' ? draft.weekdays : [],
    day_of_month: draft.frequency === 'monthly' ? draft.day_of_month : null,
    blocks: draft.blocks.map((entry) => entry.block),
  };
}

/** What still has to be filled in before the block can render, or null when it's ready. */
export function blockIssue(block: ReportBlock): string | null {
  const result = reportBlockInputSchema.safeParse(block);

  if (result.success) {
    return null;
  }
  if (block.type === 'chart' && !block.metric_key) {
    return 'Choose a reading';
  }
  if ((block.type === 'kpi' || block.type === 'table') && block.items.length === 0) {
    return 'Add a reading';
  }
  if (block.type === 'button' && !block.link_url) {
    return 'Add a link';
  }

  return result.error.issues[0]?.message ?? 'Incomplete';
}

/**
 * The draft as the preview endpoint accepts it: incomplete blocks are left out, so one
 * half-configured block never blanks the whole preview.
 */
export function previewInput(draft: ReportDraft): ReportInput {
  const input = toReportInput(draft);

  const name = draft.name.trim() || 'Untitled report';

  return {
    ...input,
    name,
    subject: draft.subject.trim() || name,
    email_title: draft.email_title.trim() || name,
    weekdays: draft.frequency === 'weekly' && (input.weekdays ?? []).length === 0 ? [1] : input.weekdays,
    recipients: [],
    blocks: draft.blocks.map((entry) => entry.block).filter((block) => blockIssue(block) === null),
  };
}

/** The builder's sections, in tab order. Every field belongs to exactly one. */
export const BUILDER_SECTIONS = ['setup', 'content', 'recipients', 'schedule', 'design'] as const;

/** A section of the report builder. */
export type BuilderSection = (typeof BUILDER_SECTIONS)[number];

const SECTION_OF_FIELD: Record<string, BuilderSection> = {
  name: 'setup',
  subject: 'setup',
  email_title: 'setup',
  preview_text: 'setup',
  sender_name: 'setup',
  blocks: 'content',
  enabled: 'schedule',
  frequency: 'schedule',
  send_time: 'schedule',
  timezone: 'schedule',
  weekdays: 'schedule',
  day_of_month: 'schedule',
  period: 'schedule',
  recipients: 'recipients',
};

/** A problem that blocks saving, tied to the section where it is fixed. */
export type DraftIssue = { section: BuilderSection; message: string };

/** Everything that blocks saving, in tab order, so each tab can show what it still needs. */
export function draftIssues(draft: ReportDraft): DraftIssue[] {
  const issues: DraftIssue[] = [];

  if (draft.blocks.length === 0) {
    issues.push({ section: 'content', message: 'Add at least one block' });
  }

  for (const [index, entry] of draft.blocks.entries()) {
    const issue = blockIssue(entry.block);

    if (issue) {
      issues.push({ section: 'content', message: `Block ${index + 1}: ${issue}` });
    }
  }
  const result = saveReportSchema.safeParse(toReportInput(draft));

  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = String(issue.path[0] ?? '');

      if (field !== 'blocks') {
        issues.push({ section: SECTION_OF_FIELD[field] ?? 'design', message: issue.message });
      }
    }
  }

  return issues.sort((a, b) => BUILDER_SECTIONS.indexOf(a.section) - BUILDER_SECTIONS.indexOf(b.section));
}

/** A block's sources as an analytics scope. Nothing chosen = the whole organisation. */
export function scopeOf(sources: ReportBlockSource[]) {
  return {
    device_ids: sources.flatMap((source) => (source.device_id ? [source.device_id] : [])),
    location_ids: sources.flatMap((source) => (source.location_id ? [source.location_id] : [])),
    template_ids: sources.flatMap((source) => (source.template_id ? [source.template_id] : [])),
    include_child_locations: true,
  };
}

type DraftAction =
  | { type: 'reset'; draft: ReportDraft }
  | { type: 'patch'; patch: Partial<ReportDraft> }
  | { type: 'set-frequency'; frequency: ReportFrequency }
  | { type: 'add-block'; block: DraftBlock; index?: number }
  | { type: 'replace-block'; block: DraftBlock }
  | { type: 'remove-block'; key: string }
  | { type: 'duplicate-block'; key: string }
  | { type: 'move-block'; key: string; offset: -1 | 1 }
  | { type: 'reorder-blocks'; keys: string[] };

function move<T>(items: T[], from: number, to: number) {
  const next = [...items];

  const [item] = next.splice(from, 1);

  if (item !== undefined) {
    next.splice(to, 0, item);
  }

  return next;
}

/** Applies a builder edit to the draft. */
export function draftReducer(draft: ReportDraft, action: DraftAction): ReportDraft {
  switch (action.type) {
    case 'reset':
      return action.draft;
    case 'patch':
      return { ...draft, ...action.patch };
    case 'set-frequency':
      return withFrequency(draft, action.frequency);
    case 'add-block': {
      const index = action.index ?? draft.blocks.length;

      return {
        ...draft,
        blocks: [...draft.blocks.slice(0, index), action.block, ...draft.blocks.slice(index)],
      };
    }
    case 'replace-block':
      return {
        ...draft,
        blocks: draft.blocks.map((block) => (block.key === action.block.key ? action.block : block)),
      };
    case 'remove-block':
      return { ...draft, blocks: draft.blocks.filter((block) => block.key !== action.key) };
    case 'duplicate-block': {
      const index = draft.blocks.findIndex((block) => block.key === action.key);

      const source = draft.blocks[index];

      if (!source) {
        return draft;
      }

      return draftReducer(draft, {
        type: 'add-block',
        block: { key: newKey(), block: structuredClone(source.block) },
        index: index + 1,
      });
    }
    case 'move-block': {
      const from = draft.blocks.findIndex((block) => block.key === action.key);

      const to = from + action.offset;

      if (from < 0 || to < 0 || to >= draft.blocks.length) {
        return draft;
      }

      return { ...draft, blocks: move(draft.blocks, from, to) };
    }
    case 'reorder-blocks': {
      const byKey = new Map(draft.blocks.map((block) => [block.key, block]));

      return {
        ...draft,
        blocks: action.keys.flatMap((key) => {
          const block = byKey.get(key);

          return block ? [block] : [];
        }),
      };
    }
  }
}
