import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { useUrlDialog } from '@/app/shared/hooks/use-url-dialog';

const ACTIONS = ['create', 'edit', 'parameters', 'rule', 'delete'] as const;

const ACTION_PERMISSION = {
  create: 'create',
  edit: 'update',
  parameters: 'update',
  rule: 'update',
  delete: 'delete',
} as const;

/** Template permissions and which template dialog is open. */
export function useTemplateActions() {
  const { can: hasPermission } = usePermissions();

  const can = {
    create: hasPermission({ template: ['create'] }),
    update: hasPermission({ template: ['update'] }),
    delete: hasPermission({ template: ['delete'] }),
  };

  // A dialog opened from a shared URL must not appear for members who can't act on it.
  const { action, targetId, open, close } = useUrlDialog(
    ACTIONS.filter((candidate) => can[ACTION_PERMISSION[candidate]]),
  );

  return {
    action,
    can,
    targetId,
    openCreate: () => open('create'),
    openEdit: (templateId: string) => open('edit', templateId),
    openParameters: (templateId: string) => open('parameters', templateId),
    openRule: (templateId: string) => open('rule', templateId),
    openDelete: (templateId: string) => open('delete', templateId),
    closeDialog: close,
  };
}
