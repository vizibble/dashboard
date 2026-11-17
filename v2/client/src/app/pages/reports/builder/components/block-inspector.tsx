import { ArrowLeftIcon, CopyIcon, TrashIcon } from '@phosphor-icons/react';

import { BLOCK_ICONS } from '@/app/pages/reports/builder/components/block-icons';
import {
  ButtonFields,
  HeadingFields,
  SpacerFields,
  TextFields,
} from '@/app/pages/reports/builder/components/fields/content-block-fields';
import {
  ChartFields,
  DeviceStatusFields,
  KpiFields,
  TableFields,
} from '@/app/pages/reports/builder/components/fields/data-block-fields';
import type { ReportBuilder } from '@/app/pages/reports/builder/hooks/use-report-builder';
import { BLOCK_LABELS } from '@/app/pages/reports/shared/lib/labels';
import type { DraftBlock } from '@/app/pages/reports/shared/lib/report-draft';
import type { ReportBlock } from '@/app/pages/reports/shared/types';
import { Button } from '@/app/shared/components/ui/button';

function BlockFields({ block, onChange }: { block: ReportBlock; onChange: (block: ReportBlock) => void }) {
  switch (block.type) {
    case 'heading':
      return <HeadingFields block={block} onChange={onChange} />;
    case 'text':
      return <TextFields block={block} onChange={onChange} />;
    case 'kpi':
      return <KpiFields block={block} onChange={onChange} />;
    case 'chart':
      return <ChartFields block={block} onChange={onChange} />;
    case 'table':
      return <TableFields block={block} onChange={onChange} />;
    case 'device_status':
      return <DeviceStatusFields block={block} onChange={onChange} />;
    case 'button':
      return <ButtonFields block={block} onChange={onChange} />;
    case 'spacer':
      return <SpacerFields block={block} onChange={onChange} />;
    case 'divider':
      return <p className="text-muted-foreground text-sm">A divider has nothing to set up.</p>;
  }
}

type BlockInspectorProps = Pick<ReportBuilder, 'dispatch' | 'select'> & { entry: DraftBlock };

/** Settings for the selected block. Changes show in the preview as you type. */
export function BlockInspector({ entry, dispatch, select }: BlockInspectorProps) {
  const { key, block } = entry;

  const Icon = BLOCK_ICONS[block.type];

  const { label, description } = BLOCK_LABELS[block.type];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" className="-ml-2" onClick={() => select(null)}>
          <ArrowLeftIcon /> All blocks
        </Button>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Duplicate block"
            title="Duplicate block"
            onClick={() => dispatch({ type: 'duplicate-block', key })}
          >
            <CopyIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Remove block"
            title="Remove block"
            onClick={() => {
              dispatch({ type: 'remove-block', key });
              select(null);
            }}
          >
            <TrashIcon />
          </Button>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="bg-muted text-muted-foreground flex size-9 items-center justify-center rounded-md">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <div>
          <h3 className="text-sm font-semibold">{label}</h3>
          <p className="text-muted-foreground text-xs">{description}</p>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        {/* Keyed so switching blocks remounts editors such as the rich-text field with the new content. */}
        <BlockFields
          key={key}
          block={block}
          onChange={(next) => dispatch({ type: 'replace-block', block: { key, block: next } })}
        />
      </div>
    </div>
  );
}
