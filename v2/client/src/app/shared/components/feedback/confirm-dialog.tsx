import type * as React from 'react';

import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';

type ConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  /** When "Cancel" would be confusing, as in "Cancel invitation". */
  cancelLabel?: string;
  destructive?: boolean;
  isPending?: boolean;
  /** Blocks confirming, e.g. while a precondition isn't met. */
  confirmDisabled?: boolean;
  /** Extra content between the description and the buttons. */
  children?: React.ReactNode;
};

/** Standard "are you sure?" dialog. Can't be dismissed while the action is running. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive,
  isPending,
  confirmDisabled,
  children,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {/* A form, so Enter confirms. */}
        <form
          className="contents"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!isPending && !confirmDisabled) {
              onConfirm();
            }
          }}
        >
          {children}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
              {cancelLabel}
            </Button>
            <Button
              type="submit"
              variant={destructive ? 'destructive' : 'default'}
              disabled={isPending || confirmDisabled}
              loading={isPending}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
