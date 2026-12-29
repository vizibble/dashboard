import type { Creatable } from '@/app/pages/(organisation)/shared/types';
import { TemplateCreateDialog } from '@/app/pages/templates/shared/components/template-create-dialog';

export const NEW_TEMPLATE: Creatable = {
  noun: 'template',
  permission: { template: ['create'] },
  Dialog: TemplateCreateDialog,
};
