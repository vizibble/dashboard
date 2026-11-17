import { Controller } from 'react-hook-form';

import { CheckboxField } from '@/app/pages/dashboards/shared/components/fields/form-fields';
import { useDashboardForm } from '@/app/pages/dashboards/shared/hooks/use-dashboard-form';
import type { DashboardDetail, DashboardTarget } from '@/app/pages/dashboards/shared/types';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { Textarea } from '@/app/shared/components/ui/textarea';

type DashboardDialogProps = {
  target: DashboardTarget;
  /** null = closed, 'new' = create, otherwise the dashboard to edit. */
  dashboard: DashboardDetail | 'new' | null;
  /** No dashboards exist on this page yet. */
  isFirst: boolean;
  onClose: () => void;
  onCreated: (dashboardId: string) => void;
};

export function DashboardDialog({ target, dashboard, isFirst, onClose, onCreated }: DashboardDialogProps) {
  const existing = dashboard !== null && dashboard !== 'new' ? dashboard : null;

  return (
    <Dialog open={dashboard !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {dashboard !== null && (
          <DashboardForm
            key={existing?.id ?? 'new'}
            target={target}
            existing={existing}
            isFirst={isFirst}
            onClose={onClose}
            onCreated={onCreated}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function DashboardForm({
  target,
  existing,
  isFirst,
  onClose,
  onCreated,
}: Omit<DashboardDialogProps, 'dashboard'> & { existing: DashboardDetail | null }) {
  const { form, onSubmit, isSaving } = useDashboardForm({ target, existing, isFirst, onClose, onCreated });

  const {
    register,
    control,
    formState: { errors },
  } = form;

  if (!existing) {
    // Minimal, fast creation form — just the essentials.
    return (
      <>
        <DialogHeader>
          <DialogTitle>New dashboard</DialogTitle>
          <DialogDescription>Give it a name. You can add widgets after it is created.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <Field>
            <FieldLabel htmlFor="dashboard-name" required>
              Name
            </FieldLabel>
            <Input
              id="dashboard-name"
              maxLength={160}
              placeholder="e.g. Line 2 overview"
              disabled={isSaving}
              aria-invalid={Boolean(errors.name)}
              {...register('name')}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </Field>
          <div className="space-y-2">
            <Controller
              name="shared"
              control={control}
              render={({ field }) => (
                <CheckboxField
                  id="dashboard-shared"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  disabled={isSaving}
                >
                  Visible to everyone in the organisation
                </CheckboxField>
              )}
            />
            <Controller
              name="isDefault"
              control={control}
              render={({ field }) => (
                <CheckboxField
                  id="dashboard-default"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  disabled={isSaving}
                >
                  Open this dashboard by default
                </CheckboxField>
              )}
            />
          </div>
          {errors.root?.message && <FieldError>{errors.root.message}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" loading={isSaving} loadingText="Creating…">
              Create dashboard
            </Button>
          </DialogFooter>
        </form>
      </>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Dashboard settings</DialogTitle>
        <DialogDescription>Rename the dashboard or change who sees it.</DialogDescription>
      </DialogHeader>
      <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
        <Field>
          <FieldLabel htmlFor="dashboard-name" required>
            Name
          </FieldLabel>
          <Input
            id="dashboard-name"
            maxLength={160}
            placeholder="e.g. Line 2 overview"
            disabled={isSaving}
            aria-invalid={Boolean(errors.name)}
            {...register('name')}
          />
          <FieldError>{errors.name?.message}</FieldError>
        </Field>
        <Field>
          <FieldLabel htmlFor="dashboard-description">Description</FieldLabel>
          <Textarea
            id="dashboard-description"
            maxLength={2000}
            rows={2}
            disabled={isSaving}
            {...register('description')}
          />
        </Field>
        <div className="space-y-2">
          <Controller
            name="shared"
            control={control}
            render={({ field }) => (
              <CheckboxField
                id="dashboard-shared"
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={isSaving}
              >
                Visible to everyone in the organisation
              </CheckboxField>
            )}
          />
          <Controller
            name="isDefault"
            control={control}
            render={({ field }) => (
              <CheckboxField
                id="dashboard-default"
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={isSaving}
              >
                Open this dashboard by default
              </CheckboxField>
            )}
          />
        </div>
        {errors.root?.message && <FieldError>{errors.root.message}</FieldError>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" loading={isSaving} loadingText="Saving…">
            Save
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
