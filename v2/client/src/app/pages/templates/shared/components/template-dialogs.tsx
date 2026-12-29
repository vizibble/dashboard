import { useNavigate } from 'react-router-dom';

import { RunRuleDialog } from '@/app/pages/templates/shared/components/run-rule-dialog';
import { TemplateCreateDialog } from '@/app/pages/templates/shared/components/template-create-dialog';
import { TemplateDeleteDialog } from '@/app/pages/templates/shared/components/template-delete-dialog';
import { TemplateEditDialog } from '@/app/pages/templates/shared/components/template-edit-dialog';
import { TemplateParametersDialog } from '@/app/pages/templates/shared/components/template-parameters-dialog';
import { useTemplateActions } from '@/app/pages/templates/shared/hooks/use-template-actions';

export function TemplateDialogs() {
  const navigate = useNavigate();

  const { action, targetId, closeDialog } = useTemplateActions();

  return (
    <>
      <TemplateCreateDialog
        open={action === 'create'}
        onClose={closeDialog}
        onCreated={(id) => void navigate(`/templates/${id}`)}
      />
      <TemplateEditDialog />
      <TemplateParametersDialog
        templateId={action === 'parameters' && targetId ? targetId : undefined}
        onClose={closeDialog}
      />
      <RunRuleDialog />
      <TemplateDeleteDialog />
    </>
  );
}
