import type { TemplateKey } from '@vizibble/shared/context';
import type { Job } from '@vizibble/shared/jobs';
import type { PickList } from '@vizibble/shared/lists';

import { isFilled } from '@/app/pages/jobs/shared/lib/job-fields';

/** What a form starts from: a job's details, without names that have left their list since. */
export function initialValues(keys: TemplateKey[], values: Job['values'], lists: PickList[]) {
  return Object.fromEntries(
    keys
      .filter((key) => !isFilled(key, keys))
      .map((key) => {
        const value = values.find((item) => item.key === key.key)?.value;

        const known =
          !key.uses_list ||
          lists.some((list) => list.key === key.key && list.options.some(({ name }) => name === value));

        return [key.key, known ? String(value ?? '') : ''];
      }),
  );
}

/** A form's values as the API takes them; an emptied one is sent as null. */
export const entered = (values: Record<string, string>) =>
  Object.entries(values).map(([key, value]) => ({ key, value: value.trim() || null }));
