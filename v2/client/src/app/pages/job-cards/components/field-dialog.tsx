import type { DeviceContext } from '@vizibble/shared/context';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import { ListOptionDialog } from '@/app/pages/shifts-and-lists/components/list-option-dialog';
import { useAddableList, useListOptions } from '@/app/pages/shifts-and-lists/shared/hooks/use-lists';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { Input } from '@/app/shared/components/ui/input';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

export type Field = DeviceContext['current'][number];

/** Changes one detail of the running job from now: tap a saved name, or type a value. */
export function FieldDialog({ jobId, field, onClose }: { jobId: string; field: Field; onClose: () => void }) {
  const { organisation } = useOrganisationContext();

  const options = useListOptions(organisation.id, field.key);

  const list = useAddableList(organisation.id, field.key);

  const [adding, setAdding] = useState(false);

  const { update } = useJobCardMutations(organisation.id);

  const [text, setText] = useState(field.value?.toString() ?? '');

  const isNumber = field.data_type === 'number';

  const save = (value: string) => {
    const trimmed = value.trim();

    let next: string | number | null = trimmed || null;

    if (isNumber && trimmed !== '') {
      next = Number(trimmed);
    }
    update.mutate(
      { id: jobId, values: { at: new Date().toISOString(), values: [{ key: field.key, value: next }] } },
      {
        onSuccess: () => {
          toast({ variant: 'success', title: `${field.label} changed` });
          onClose();
        },
        onError: (cause) =>
          toast({
            variant: 'destructive',
            title: `Couldn't change ${field.label}`,
            description: getErrorMessage(cause),
          }),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !update.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change {field.label}</DialogTitle>
          <DialogDescription>Applies from now.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            save(text);
          }}
        >
          {field.uses_list && options.length === 0 && (
            <p className="text-muted-foreground text-sm">
              Nothing to choose from yet.{!list && ' Ask your manager to add entries.'}
            </p>
          )}
          {field.uses_list ? (
            <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto">
              {options.map(({ id, name }) => (
                <Button
                  key={id}
                  type="button"
                  variant={name === field.value ? 'default' : 'outline'}
                  className="border-border h-14 rounded-lg whitespace-normal"
                  disabled={update.isPending}
                  onClick={() => save(name)}
                >
                  {name}
                </Button>
              ))}
            </div>
          ) : (
            <Input
              aria-label={field.label}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- the dialog opens for this one field.
              autoFocus
              type={isNumber ? 'number' : 'text'}
              inputMode={isNumber ? 'decimal' : 'text'}
              step="any"
              className="h-14 text-2xl"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={update.isPending} onClick={onClose}>
              Cancel
            </Button>
            {field.uses_list && list && (
              <Button type="button" disabled={update.isPending} onClick={() => setAdding(true)}>
                Add {field.label.toLowerCase()}
              </Button>
            )}
            {!field.uses_list && (
              <Button type="submit" loading={update.isPending}>
                Change {field.label}
              </Button>
            )}
          </DialogFooter>
        </form>
        {adding && list && <ListOptionDialog list={list} onSaved={save} onClose={() => setAdding(false)} />}
      </DialogContent>
    </Dialog>
  );
}
