import { zodResolver } from '@hookform/resolvers/zod';
import { isValidTimezone } from '@vizibble/shared/organisation';
import { useRef, useState, type SubmitEvent } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';

import { checkSlugAvailability, createOrganisation } from '@/app/pages/(organisation)/setup/api';
import { slugCandidate } from '@/app/pages/(organisation)/setup/lib/organisation-slug';
import {
  organisationSchema,
  type OrganisationFormValues,
} from '@/app/pages/(organisation)/setup/schemas/organisation-setup-schema';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';
import { browserTimezone } from '@/app/shared/utils/time/timezones';

const SLUG_ATTEMPTS = 4;

/** The device's timezone when the runtime knows it, else UTC. */
function defaultTimezone() {
  const device = browserTimezone();

  return device && isValidTimezone(device) ? device : 'UTC';
}

/** Organisation setup form: derives the slug from the name, checks it is free, then creates the organisation. */
export function useCreateOrganisation() {
  const navigate = useNavigate();

  const submitting = useRef(false);

  const [error, setError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<OrganisationFormValues>({
    resolver: zodResolver(organisationSchema),
    defaultValues: { name: '', location: '', timezone: defaultTimezone() },
    mode: 'onBlur',
  });

  /** Finds a free slug for the name, then creates the organisation. Returns an error message, or null on success. */
  async function submit(values: OrganisationFormValues): Promise<string | null> {
    let slug: string | null = null;

    try {
      for (let attempt = 0; attempt < SLUG_ATTEMPTS && !slug; attempt++) {
        const candidate = slugCandidate(values.name, attempt);

        if (await checkSlugAvailability(candidate)) {
          slug = candidate;
        }
      }
    } catch {
      return 'Could not check the organisation name. Try again.';
    }
    if (!slug) {
      form.setError('name', { type: 'manual', message: 'Try a different name.' });

      return null;
    }
    try {
      await createOrganisation(values, slug);
    } catch (cause: unknown) {
      return getErrorMessage(cause, 'Could not create the organisation.');
    }
    void navigate('/dashboard');

    return null;
  }

  async function onSubmit(values: OrganisationFormValues) {
    if (submitting.current) {
      return;
    }
    submitting.current = true;
    setIsSubmitting(true);
    setError(null);
    try {
      setError(await submit(values));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  return {
    form,
    error,
    isSubmitting,
    onSubmit: (event: SubmitEvent<HTMLFormElement>) => {
      void form.handleSubmit(onSubmit)(event);
    },
    clearError: () => setError(null),
  };
}
