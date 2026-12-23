import type { OrganisationSettings } from '@vizibble/shared/organisation';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchSettings } from '@/app/pages/settings/shared/hooks/use-settings-queries';
import { ReadOnlyNote } from '@/app/pages/shifts-and-lists/components/read-only-note';
import { ShiftsFieldset } from '@/app/pages/shifts-and-lists/components/shifts-fieldset';
import { TimezoneField } from '@/app/pages/shifts-and-lists/components/timezone-field';
import { useWorkingDayForm } from '@/app/pages/shifts-and-lists/shared/hooks/use-working-day-form';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { ErrorPanel } from '@/app/shared/components/states/error-panel';
import { Button } from '@/app/shared/components/ui/button';
import { Skeleton } from '@/app/shared/components/ui/skeleton';

/** Time zone, day start and shifts: one card with its own Save. */
export function WorkingDaySection() {
  const { organisation } = useOrganisationContext();

  const { data: settings, isPending, isError, refetch } = useFetchSettings(organisation.id);

  if (isPending) {
    return <Skeleton className="h-40 w-full rounded-[1.25rem]" />;
  }
  if (isError) {
    return (
      <ErrorPanel
        title="Could not load the working day"
        message="Please check your internet connection and try again."
        onRetry={() => void refetch()}
      />
    );
  }

  return <WorkingDayForm key={organisation.id} settings={settings} />;
}

function WorkingDayForm({ settings }: { settings: OrganisationSettings }) {
  const { form, canEdit, isSaving, onSubmit } = useWorkingDayForm(settings);

  const {
    control,
    reset,
    formState: { isDirty, errors },
  } = form;

  const disabled = !canEdit || isSaving;

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate>
      <FormView>
        <FormSection title="Working day & shifts" columns={1}>
          {!canEdit && <ReadOnlyNote />}
          <TimezoneField control={control} disabled={disabled} />
          <ShiftsFieldset form={form} disabled={disabled} />
          {canEdit && (
            <div className="flex items-center justify-end gap-2 border-t pt-4">
              {errors.root ? (
                <p className="text-destructive mr-auto text-sm">{errors.root.message}</p>
              ) : (
                isDirty && <p className="text-muted-foreground mr-auto text-xs">You have unsaved changes</p>
              )}
              <Button type="button" variant="ghost" disabled={!isDirty || isSaving} onClick={() => reset()}>
                Discard
              </Button>
              <Button type="submit" loading={isSaving} loadingText="Saving…" disabled={!isDirty}>
                Save working day
              </Button>
            </div>
          )}
        </FormSection>
      </FormView>
    </form>
  );
}
