import { oeeContextKeys } from '@vizibble/shared/context';
import type { ListOption, PickList } from '@vizibble/shared/lists';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useListMutations } from '@/app/pages/production-setup/shared/hooks/use-lists';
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

const toNumber = (text: string) => (text.trim() === '' ? null : Number(text));

export function ListOptionDialog({
  list,
  option,
  onClose,
}: {
  list: PickList;
  option?: ListOption;
  onClose: () => void;
}) {
  const { organisation } = useOrganisationContext();

  const [name, setName] = useState(option?.name ?? '');

  const [idealRate, setIdealRate] = useState(option?.ideal_rate?.toString() ?? '');

  const [countsPerUnit, setCountsPerUnit] = useState(option?.counts_per_unit?.toString() ?? '');

  const { save } = useListMutations(organisation.id);

  const { isPending, error } = save;

  const isItem = list.key === 'item';

  const rates = [
    { id: oeeContextKeys.idealRate, label: 'Ideal units per hour', value: idealRate, set: setIdealRate },
    {
      id: oeeContextKeys.countsPerUnit,
      label: 'Counts per unit',
      value: countsPerUnit,
      set: setCountsPerUnit,
    },
  ];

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
            save.mutate(
              {
                parameterId: list.parameter_id,
                optionId: option?.id,
                values: {
                  name: name.trim(),
                  ideal_rate: toNumber(idealRate),
                  counts_per_unit: toNumber(countsPerUnit),
                },
              },
              {
                onSuccess: () => {
                  toast({ variant: 'success', title: `${name.trim()} saved` });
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
          {isItem &&
            rates.map((rate) => (
              <Field key={rate.id}>
                <FieldLabel htmlFor={`option-${rate.id}`}>{rate.label}</FieldLabel>
                <Input
                  id={`option-${rate.id}`}
                  type="number"
                  min="0"
                  step="any"
                  value={rate.value}
                  disabled={isPending}
                  onChange={(event) => rate.set(event.target.value)}
                />
              </Field>
            ))}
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
