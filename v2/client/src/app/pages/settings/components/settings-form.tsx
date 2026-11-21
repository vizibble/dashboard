import type { OrganisationSettings } from '@vizibble/shared/settings';

import { ProductionDaySection } from '@/app/pages/settings/components/production-day-section';
import { TimezoneField } from '@/app/pages/settings/components/timezone-field';
import { useSettingsForm } from '@/app/pages/settings/shared/hooks/use-settings-form';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { Button } from '@/app/shared/components/ui/button';
import { Spinner } from '@/app/shared/components/ui/spinner';

/** All organisation settings, grouped in sections. New settings add a field to a section. */
export function SettingsForm({ settings }: { settings: OrganisationSettings }) {
  const { form, canEdit, isSaving, onSubmit } = useSettingsForm(settings);

  const {
    control,
    reset,
    formState: { isDirty, errors },
  } = form;

  const disabled = !canEdit || isSaving;

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate>
      <FormView>
        <FormSection title="General" columns={2}>
          <TimezoneField control={control} disabled={disabled} />
        </FormSection>
        <ProductionDaySection form={form} disabled={disabled} />
        {canEdit ? (
          <div className="bg-background/95 sticky bottom-0 flex items-center justify-end gap-2 border-t px-4 py-3 backdrop-blur max-md:bottom-(--mobile-nav-height) sm:px-6">
            {errors.root ? (
              <p className="text-destructive mr-auto text-sm">{errors.root.message}</p>
            ) : (
              isDirty && <p className="text-muted-foreground mr-auto text-xs">You have unsaved changes</p>
            )}
            <Button type="button" variant="ghost" disabled={!isDirty || isSaving} onClick={() => reset()}>
              Discard
            </Button>
            <Button type="submit" disabled={!isDirty || isSaving}>
              {isSaving && <Spinner aria-hidden="true" />}
              Save changes
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground px-4 py-3 text-xs sm:px-6">
            Only owners and admins can change these.
          </p>
        )}
      </FormView>
    </form>
  );
}
