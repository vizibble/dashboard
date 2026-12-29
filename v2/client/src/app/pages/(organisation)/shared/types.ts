import type { Permissions } from '@vizibble/shared/permissions';
import type { ComponentType } from 'react';

export type CreateDialogProps = {
  open: boolean;
  /** What the person already typed as its name. */
  initialName?: string;
  onClose: () => void;
  onCreated: (id: string) => void;
};

/** Something a form can depend on, and the dialog that makes one. Each kind exports its own. */
export type Creatable = {
  noun: string;
  permission: Permissions;
  Dialog: ComponentType<CreateDialogProps>;
};
