import { oeeContextKeys } from '@vizibble/shared/context';
import type { ListOption, PickList } from '@vizibble/shared/lists';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { PickField } from '@/app/pages/job-cards/components/pick-field';
import { useListMutations } from '@/app/pages/shifts-and-lists/shared/hooks/use-lists';
import { unitSizes } from '@/app/pages/shifts-and-lists/shared/lib/unit-sizes';
import { useFetchParameters } from '@/app/pages/templates/shared/hooks/use-template-queries';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

export function ListOptionDialog({
  list,
  option,
  initialName = '',
  onSaved,
  onClose,
}: {
  list: PickList;
  option?: ListOption;
  initialName?: string;
  onSaved?: (name: string) => void;
  onClose: () => void;
}) {
  const { organisation } = useOrganisationContext();

  const [name, setName] = useState(option?.name ?? initialName);

  // What has a usual value starts filled in; one count is one piece unless the item says otherwise.
  const [values, setValues] = useState<Record<string, string>>(() => ({
    ...(list.fills.some(({ key }) => key === oeeContextKeys.countsPerUnit)
      ? { [oeeContextKeys.countsPerUnit]: '1' }
      : {}),
    ...Object.fromEntries((option?.values ?? []).map(({ key, value }) => [key, String(value)])),
  }));

  const { save } = useListMutations(organisation.id);

  const { isPending, error } = save;

  const { data: catalogue = [] } = useFetchParameters(organisation.id);

  const sizes = unitSizes(
    catalogue,
    new Map(
      list.fills
        .filter(({ data_type }) => data_type === 'number')
        .map(({ key }) => [key, values[key]?.trim() ? Number(values[key]) : null]),
    ),
  );

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {option ? 'Edit' : 'Add'} {list.label.toLowerCase()}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            // It can open from inside another form.
            event.stopPropagation();
            save.mutate(
              {
                parameterId: list.parameter_id,
                optionId: option?.id,
                values: {
                  name: name.trim(),
                  values: list.fills.flatMap(({ key, data_type }) => {
                    const text = values[key]?.trim();

                    return text ? [{ key, value: data_type === 'number' ? Number(text) : text }] : [];
                  }),
                },
              },
              {
                onSuccess: () => {
                  toast({ variant: 'success', title: `${name.trim()} saved` });
                  onSaved?.(name.trim());
                  onClose();
                },
              },
            );
          }}
        >
          <Field>
            <FieldLabel htmlFor="option-name" required>
              Name
            </FieldLabel>
            <Input
              id="option-name"
              // eslint-disable-next-line jsx-a11y/no-autofocus -- first field of the dialog.
              autoFocus
              maxLength={160}
              value={name}
              disabled={isPending}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          {list.fills.map(({ key, label, data_type, uses_list }) => {
            const id = `option-${key}`;

            const set = (value: string) => setValues((current) => ({ ...current, [key]: value }));

            return (
              <Field key={key}>
                <FieldLabel htmlFor={id}>{label}</FieldLabel>
                {uses_list ? (
                  <PickField id={id} label={label} listKey={key} value={values[key] ?? ''} onChange={set} />
                ) : (
                  <Input
                    id={id}
                    type={data_type === 'number' ? 'number' : 'text'}
                    step="any"
                    value={values[key] ?? ''}
                    disabled={isPending}
                    onChange={(event) => set(event.target.value)}
                  />
                )}
              </Field>
            );
          })}
          {sizes.length > 0 && (
            <ul aria-label="Check" className="bg-muted space-y-1 rounded-lg px-4 py-3 text-sm tabular-nums">
              {sizes.map(({ key, unit, size, base }) => (
                <li key={key}>
                  1 {unit} = <b>{size.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</b> {base}
                </li>
              ))}
            </ul>
          )}
          <FieldError>{error ? getErrorMessage(error) : undefined}</FieldError>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={isPending} loadingText="Saving…" disabled={!name.trim()}>
              {option ? 'Save' : 'Add'} {list.label.toLowerCase()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
