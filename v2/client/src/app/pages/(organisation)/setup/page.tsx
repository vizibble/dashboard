import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

import { LocationInput } from '@/app/pages/(organisation)/setup/components/location-input';
import { useCreateOrganisation } from '@/app/pages/(organisation)/setup/hooks/use-create-organisation';
import { StatusBanner } from '@/app/shared/components/feedback/status-banner';
import { TimezonePicker } from '@/app/shared/components/forms/timezone-picker';
import { BrandLogo } from '@/app/shared/components/layout/brand-logo';
import orgSetupBanner from '../../../../assets/images/org-setup-banner.webp';

export function OrganisationSetupPage() {
  const { form, error, isSubmitting, onSubmit, clearError } = useCreateOrganisation();

  const {
    register,
    setValue,
    watch,
    formState: { errors },
  } = form;

  const location = watch('location');

  const timezone = watch('timezone');

  return (
    <main className="bg-app min-h-svh">
      <header className="mb-8 flex p-6 md:p-10">
        <BrandLogo />
      </header>

      <div className="mx-auto w-full max-w-md px-4 sm:px-6">
        <section>
          <img
            src={orgSetupBanner}
            alt=""
            aria-hidden="true"
            width={1600}
            height={533}
            decoding="async"
            className="h-28 w-full object-cover sm:h-32"
          />
          <div className="mb-6">
            <h1 className="text-center text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
              Create your <span className="text-primary">organisation</span>
            </h1>
            <p className="text-muted-foreground mt-2 text-center text-sm leading-6">
              Set up your organisation to manage your team.
            </p>
          </div>
          {error && (
            <StatusBanner variant="destructive" className="mb-3">
              {error}
            </StatusBanner>
          )}

          <form
            onSubmit={(event) => {
              clearError();
              void onSubmit(event);
            }}
            className="space-y-5"
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="organisation-name" required>
                  Organisation name
                </FieldLabel>
                <Input
                  id="organisation-name"
                  placeholder="e.g. Coca Cola"
                  autoComplete="organization"
                  maxLength={100}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(errors.name)}
                  {...register('name')}
                />
                <FieldError>{errors.name?.message}</FieldError>
              </Field>

              <Field>
                <FieldLabel htmlFor="org-location" required>
                  Location
                </FieldLabel>
                <LocationInput
                  id="org-location"
                  value={location}
                  disabled={isSubmitting}
                  hasError={Boolean(errors.location)}
                  onChange={(value) =>
                    setValue('location', value, {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                  }
                />
                <FieldError>{errors.location?.message}</FieldError>
              </Field>

              <Field>
                <FieldLabel htmlFor="org-timezone">Time zone</FieldLabel>
                <TimezonePicker
                  id="org-timezone"
                  value={timezone}
                  disabled={isSubmitting}
                  onChange={(value) =>
                    setValue('timezone', value, { shouldValidate: true, shouldDirty: true })
                  }
                />
                <FieldError>{errors.timezone?.message}</FieldError>
              </Field>
            </FieldGroup>

            <Button type="submit" className="h-11 w-full" loading={isSubmitting} loadingText="Creating…">
              Create organisation
            </Button>
          </form>
        </section>
      </div>
    </main>
  );
}
