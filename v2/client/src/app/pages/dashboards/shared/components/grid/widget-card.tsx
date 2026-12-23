import {
  CopyIcon,
  DotsSixVerticalIcon,
  DotsThreeIcon,
  DownloadSimpleIcon,
  InfoIcon,
  PencilSimpleIcon,
  TrashIcon,
} from '@phosphor-icons/react';

import { DRAG_HANDLE_CLASS } from '@/app/pages/dashboards/shared/components/grid/dashboard-grid';
import { WidgetBody } from '@/app/pages/dashboards/shared/components/grid/widget-body';
import { WidgetFrame } from '@/app/pages/dashboards/shared/components/grid/widget-frame';
import { csvFilename, downloadCsv, resultToCsv } from '@/app/pages/dashboards/shared/lib/export-csv';
import {
  HEIGHT_OPTIONS,
  MISSING_REASON_LABELS,
  WIDTH_OPTIONS,
} from '@/app/pages/dashboards/shared/lib/labels';
import { showsUnitInTitle } from '@/app/pages/dashboards/shared/lib/widget-capabilities';
import type { AnalyticsResult, Widget } from '@/app/pages/dashboards/shared/types';
import { hasValues, type WidgetPresentation } from '@/app/pages/dashboards/shared/widgets/types';
import { Button } from '@/app/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/app/shared/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/shared/components/ui/tooltip';
import { cn } from '@/app/shared/utils/cn';
import { pluralise } from '@/app/shared/utils/pluralise';

/** Small note under the title when part of the scope has no data or results were capped. */
function DataNote({ result }: { result: AnalyticsResult | undefined }) {
  if (!result || result.error || (!result.truncated && result.missing.length === 0)) {
    return null;
  }
  const lines = result.missing.map((item) => `${item.device_name} ${MISSING_REASON_LABELS[item.reason]}`);

  if (result.truncated) {
    lines.push('Only part of the data is shown. Narrow the machines or time range to see all of it.');
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={
            result.truncated && result.missing.length === 0
              ? 'Only part of the data is shown'
              : `${pluralise(result.missing.length, 'device')} without data`
          }
          className={cn(result.truncated ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}
        >
          <InfoIcon aria-hidden="true" />
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-72">
        <ul className="space-y-0.5">
          {lines.slice(0, 12).map((line) => (
            <li key={line}>{line}</li>
          ))}
          {lines.length > 12 && <li>…and {lines.length - 12} more</li>}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}

type WidgetCardProps = {
  widget: Pick<Widget, 'id' | 'width' | 'height'> & WidgetPresentation;
  result: AnalyticsResult | undefined;
  isLoading: boolean;
  isError: boolean;
  noActivity?: string;
  /** Edit mode: dashed outline, drag grip and size controls. */
  editing?: boolean;
  /** Edit, duplicate and remove are offered only to people who can edit the dashboard. */
  canEdit?: boolean;
  onEdit?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onResize?: (size: { width?: number; height?: number }) => void;
};

export function WidgetCard({
  widget,
  result,
  isLoading,
  isError,
  noActivity,
  editing = false,
  canEdit = false,
  onEdit,
  onDuplicate,
  onDelete,
  onResize,
}: WidgetCardProps) {
  return (
    <WidgetFrame
      title={widget.title}
      unit={result?.metric && showsUnitInTitle(widget.type) && widget.show_unit ? result.metric.symbol : null}
      className={cn(
        'transition-interactive',
        editing ? 'border-primary/40 border-dashed' : 'hover:border-foreground/15 hover:shadow-md',
      )}
      // While editing, the whole title row is the drag handle; its buttons still work.
      headerClassName={cn(editing && `${DRAG_HANDLE_CLASS} cursor-grab select-none active:cursor-grabbing`)}
      leading={
        editing && (
          <span className="text-muted-foreground -ml-1.5 shrink-0 p-0.5" title="Drag to move">
            <DotsSixVerticalIcon size={16} weight="bold" aria-hidden="true" />
          </span>
        )
      }
      actions={
        <>
          <DataNote result={result} />
          <WidgetMenu
            widget={widget}
            result={result}
            editing={editing}
            canEdit={canEdit}
            onEdit={onEdit}
            onDuplicate={onDuplicate}
            onDelete={onDelete}
            onResize={onResize}
          />
        </>
      }
    >
      <WidgetBody
        presentation={widget}
        result={result}
        isLoading={isLoading}
        isError={isError}
        noActivity={noActivity}
      />
    </WidgetFrame>
  );
}

type WidgetMenuProps = Omit<WidgetCardProps, 'isLoading' | 'isError'>;

/** Per-widget actions. Shown on hover or focus; always visible on touch screens and while editing. */
function WidgetMenu({
  widget,
  result,
  editing,
  canEdit,
  onEdit,
  onDuplicate,
  onDelete,
  onResize,
}: WidgetMenuProps) {
  const downloadable = result && !result.error && hasValues(result) ? result : null;

  if (!canEdit && !downloadable) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`${widget.title} actions`}
          className={cn(
            'text-muted-foreground data-[state=open]:opacity-100',
            !editing &&
              'opacity-0 group-focus-within/widget:opacity-100 group-hover/widget:opacity-100 pointer-coarse:opacity-100',
          )}
        >
          <DotsThreeIcon weight="bold" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {canEdit && (
          <DropdownMenuItem onSelect={onEdit}>
            <PencilSimpleIcon aria-hidden="true" />
            Edit
          </DropdownMenuItem>
        )}
        {canEdit && (
          <DropdownMenuItem onSelect={onDuplicate}>
            <CopyIcon aria-hidden="true" />
            Duplicate
          </DropdownMenuItem>
        )}
        {editing && <SizeMenu widget={widget} onResize={onResize} />}
        {downloadable && (
          <DropdownMenuItem
            onSelect={() => downloadCsv(csvFilename(widget.title), resultToCsv(downloadable))}
          >
            <DownloadSimpleIcon aria-hidden="true" />
            Download CSV
          </DropdownMenuItem>
        )}
        {canEdit && <DropdownMenuSeparator />}
        {canEdit && (
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <TrashIcon aria-hidden="true" />
            Remove
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Keyboard-accessible alternative to drag-resizing. */
function SizeMenu({ widget, onResize }: Pick<WidgetCardProps, 'widget' | 'onResize'>) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>Size</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-40">
        <DropdownMenuLabel>Width</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={String(widget.width)}
          onValueChange={(value) => onResize?.({ width: Number(value) })}
        >
          {WIDTH_OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={String(option.value)}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Height</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={String(widget.height)}
          onValueChange={(value) => onResize?.({ height: Number(value) })}
        >
          {HEIGHT_OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={String(option.value)}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
