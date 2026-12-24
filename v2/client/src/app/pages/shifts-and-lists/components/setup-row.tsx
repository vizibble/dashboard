import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';

import { Button } from '@/app/shared/components/ui/button';

type SetupRowProps = {
  name: string;
  detail?: string;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

/** One entry of a setup list, with its edit and delete buttons. */
export function SetupRow({ name, detail, canEdit, onEdit, onDelete }: SetupRowProps) {
  return (
    <li className="flex min-h-12 items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <p className="text-sm wrap-break-word">{name}</p>
        {detail && <p className="text-muted-foreground text-xs tabular-nums">{detail}</p>}
      </div>
      {canEdit && (
        <div className="flex shrink-0 gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            className="text-muted-foreground"
            aria-label={`Edit ${name}`}
            onClick={onEdit}
          >
            <PencilSimpleIcon aria-hidden="true" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            className="text-muted-foreground hover:text-destructive"
            aria-label={`Delete ${name}`}
            onClick={onDelete}
          >
            <TrashIcon aria-hidden="true" />
          </Button>
        </div>
      )}
    </li>
  );
}
