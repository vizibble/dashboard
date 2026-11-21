import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  DotsSixVerticalIcon,
  TrashIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { Reorder, useDragControls } from 'motion/react';

import { AGGREGATION_LABELS } from '@/app/pages/dashboards/shared/lib/labels';
import { BLOCK_ICONS } from '@/app/pages/reports/builder/components/block-icons';
import type { ReportBuilder } from '@/app/pages/reports/builder/hooks/use-report-builder';
import { BLOCK_LABELS, CHART_TYPE_LABELS } from '@/app/pages/reports/shared/lib/labels';
import { blockIssue, type DraftBlock } from '@/app/pages/reports/shared/lib/report-draft';
import type { ReportBlock, ReportBlockSource } from '@/app/pages/reports/shared/types';
import { RowActions } from '@/app/shared/components/row-actions';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { cn } from '@/app/shared/utils/cn';
import { pluralise } from '@/app/shared/utils/pluralise';

function plainText(html: string) {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';
}

/** A one-line reminder of what the block shows, so the outline is readable without opening it. */
function sourcesText(sources: ReportBlockSource[]) {
  const [first] = sources;

  if (!first) {
    return 'All devices';
  }
  if (first.location_id) {
    return 'One location';
  }
  if (first.template_id) {
    return 'One template';
  }

  return pluralise(sources.length, 'device');
}

/** A one-line description of how the block is set up, so the outline reads without opening it. */
function blockSummary(block: ReportBlock): string {
  switch (block.type) {
    case 'heading':
      return block.text;
    case 'text':
      return plainText(block.html) || 'Empty text';
    case 'kpi':
      return [sourcesText(block.sources), pluralise(block.items.length, 'card')].join(' · ');
    case 'table':
      return [sourcesText(block.sources), pluralise(block.items.length, 'column')].join(' · ');
    case 'chart':
      return [
        CHART_TYPE_LABELS[block.chart_type],
        block.metric_key,
        AGGREGATION_LABELS[block.aggregation].toLowerCase(),
        sourcesText(block.sources),
      ].join(' · ');
    case 'device_status':
      return [sourcesText(block.sources), block.show_devices ? 'shows offline devices' : 'counts only'].join(
        ' · ',
      );
    case 'button':
      return `${block.text} → ${block.link_url || 'no link yet'}`;
    case 'divider':
      return 'A line between sections';
    case 'spacer':
      return `${block.height}px of space`;
  }
}

type OutlineItemProps = {
  entry: DraftBlock;
  index: number;
  count: number;
  readOnly: boolean;
} & Pick<ReportBuilder, 'dispatch' | 'select'>;

function OutlineItem({ entry, index, count, readOnly, dispatch, select }: OutlineItemProps) {
  const { key, block } = entry;

  const controls = useDragControls();

  const Icon = BLOCK_ICONS[block.type];

  const issue = blockIssue(block);

  const label = BLOCK_LABELS[block.type].label;

  return (
    <Reorder.Item
      value={key}
      dragListener={false}
      dragControls={controls}
      className="bg-card group relative flex items-center gap-1 rounded-lg border pr-1 shadow-xs"
    >
      {!readOnly && (
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          onPointerDown={(event) => controls.start(event)}
          title="Drag to reorder"
          className="text-muted-foreground hover:text-foreground hover:bg-muted flex cursor-grab touch-none items-center self-stretch rounded-l-lg px-1.5 active:cursor-grabbing"
        >
          <DotsSixVerticalIcon weight="bold" className="size-4" />
        </button>
      )}
      <button
        type="button"
        onClick={() => select(key)}
        className={cn(
          'focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-2.5 text-left focus-visible:ring-2 focus-visible:outline-none',
          readOnly && 'pl-3',
        )}
      >
        <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-md">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-medium">{label}</span>
          <span
            className={cn(
              'truncate text-xs',
              issue ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground',
            )}
          >
            {issue ? (
              <span className="inline-flex items-center gap-1">
                <WarningCircleIcon aria-hidden="true" className="size-3" /> {issue}
              </span>
            ) : (
              blockSummary(block)
            )}
          </span>
        </span>
      </button>
      {!readOnly && (
        <RowActions
          label={`${label} block ${index + 1}`}
          actions={[
            index > 0 && {
              label: 'Move up',
              icon: <ArrowUpIcon />,
              onClick: () => dispatch({ type: 'move-block', key: key, offset: -1 }),
            },
            index < count - 1 && {
              label: 'Move down',
              icon: <ArrowDownIcon />,
              onClick: () => dispatch({ type: 'move-block', key: key, offset: 1 }),
            },
            {
              label: 'Duplicate',
              icon: <CopyIcon />,
              onClick: () => dispatch({ type: 'duplicate-block', key: key }),
            },
            'separator',
            {
              label: 'Remove',
              icon: <TrashIcon />,
              destructive: true,
              onClick: () => dispatch({ type: 'remove-block', key: key }),
            },
          ]}
        />
      )}
    </Reorder.Item>
  );
}

type BlockOutlineProps = Pick<ReportBuilder, 'dispatch' | 'select'> & {
  blocks: DraftBlock[];
  readOnly: boolean;
};

/** The email's blocks in order. Drag the handle or use Move up / Move down to reorder. */
export function BlockOutline({ blocks, readOnly, dispatch, select }: BlockOutlineProps) {
  if (blocks.length === 0) {
    return (
      <EmptyState
        variant="card"
        title="Your email is empty"
        description="Add headings, key numbers, charts and tables. They appear in the email in this order."
      />
    );
  }

  return (
    <Reorder.Group
      axis="y"
      values={blocks.map((entry) => entry.key)}
      onReorder={(keys) => dispatch({ type: 'reorder-blocks', keys })}
      className="flex flex-col gap-2"
      aria-label="Email blocks"
    >
      {blocks.map((entry, index) => (
        <OutlineItem
          key={entry.key}
          entry={entry}
          index={index}
          count={blocks.length}
          readOnly={readOnly}
          dispatch={dispatch}
          select={select}
        />
      ))}
    </Reorder.Group>
  );
}
