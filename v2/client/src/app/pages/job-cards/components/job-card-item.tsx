import { TrashIcon } from '@phosphor-icons/react';
import type { JobCard } from '@vizibble/shared/job-cards';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { JobTimes } from '@/app/pages/job-cards/components/job-times';
import { PickField } from '@/app/pages/job-cards/components/pick-field';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import { formatCount, namesDuring, rejectedTotal } from '@/app/pages/job-cards/shared/lib/job';
import { isEntered } from '@/app/pages/job-cards/shared/lib/job-fields';
import { useFetchPickLists } from '@/app/pages/production-setup/shared/hooks/use-lists';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { Indicator } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';
import { FieldError } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { Label } from '@/app/shared/components/ui/label';
import { toast, toastError } from '@/app/shared/hooks/use-toast';
import { formatDateTime } from '@/app/shared/utils/time/format-date';

type JobCardValue = JobCard['values'][number];

/** Corrects a value. Saves when the field loses focus, so a half-typed number is never stored. */
function ValueField({ cardId, value, canEdit }: { cardId: string; value: JobCardValue; canEdit: boolean }) {
  const { organisation } = useOrganisationContext();

  const { update } = useJobCardMutations(organisation.id);

  const saved = value.value?.toString() ?? '';

  const [text, setText] = useState(saved);

  const { data: lists } = useFetchPickLists(organisation.id);

  const options =
    value.data_type === 'string'
      ? (lists?.find((list) => list.key === value.key)?.options.map((option) => option.name) ?? [])
      : [];

  const save = (input = text) => {
    if (input === saved) {
      return;
    }
    setText(input);
    const trimmed = input.trim();

    const next = value.data_type === 'number' && trimmed !== '' ? Number(trimmed) : trimmed || null;

    update.mutate(
      { id: cardId, values: { values: [{ key: value.key, value: next }] } },
      {
        onSuccess: () => toast({ variant: 'success', title: `${value.label} saved` }),
      },
    );
  };

  const id = `job-card-${cardId}-${value.key}`;

  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{value.label}</Label>
      {options.length > 0 && canEdit ? (
        <PickField id={id} label={value.label} value={text} options={options} onChange={save} />
      ) : (
        <Input
          id={id}
          type={value.data_type === 'number' ? 'number' : 'text'}
          value={text}
          readOnly={!canEdit}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => save()}
        />
      )}
      {update.isError && (
        <div className="flex items-center justify-between gap-2">
          <FieldError>Couldn&apos;t save. Check your connection and try again.</FieldError>
          <Button size="sm" variant="link" loading={update.isPending} onClick={() => save()}>
            Retry
          </Button>
        </div>
      )}
    </div>
  );
}

function status(card: JobCard) {
  if (!card.ended_at) {
    return { label: 'Running', tone: 'green' as const };
  }

  return card.paused
    ? { label: 'Paused', tone: 'orange' as const }
    : { label: 'Ended', tone: 'gray' as const };
}

export function JobCardItem({
  card,
  canEdit,
  onAddRejects,
}: {
  card: JobCard;
  canEdit: boolean;
  onAddRejects: () => void;
}) {
  const { organisation } = useOrganisationContext();

  const { remove, removeReject } = useJobCardMutations(organisation.id);

  const [open, setOpen] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);

  const [deleting, setDeleting] = useState<JobCard['rejects'][number]>();

  const state = status(card);

  const item = namesDuring(card, 'item').at(-1)?.value;

  const operators = [...new Set(namesDuring(card, 'operator').map((change) => change.value))];

  const rejected = rejectedTotal(card);

  const summary = [item, operators.join(', '), rejected > 0 ? `${formatCount(rejected)} rejected` : '']
    .filter(Boolean)
    .join(', ');

  return (
    <details className="bg-card rounded-2xl border" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="flex cursor-pointer items-start justify-between gap-3 p-4">
        <span className="min-w-0">
          <span className="block font-medium">{card.device_name}</span>
          <span className="text-muted-foreground block text-sm">
            {formatDateTime(card.started_at)}
            {card.ended_at ? ` to ${formatDateTime(card.ended_at)}` : ''}
          </span>
          {summary && <span className="block truncate text-sm">{summary}</span>}
        </span>
        <Indicator tone={state.tone}>{state.label}</Indicator>
      </summary>

      {open && (
        <div className="grid gap-6 border-t p-4">
          <details>
            <summary className="cursor-pointer text-sm font-medium">Correct job details</summary>
            <div className="grid gap-4 pt-3">
              {canEdit && (
                <JobTimes key={`${card.started_at.getTime()}-${card.ended_at?.getTime()}`} card={card} />
              )}
              {card.values
                // The machine's total; editing it here would count rejects twice.
                .filter(isEntered)
                .map((value) => (
                  <ValueField
                    key={`${value.key}:${value.value ?? ''}`}
                    cardId={card.id}
                    value={value}
                    canEdit={canEdit}
                  />
                ))}
            </div>
          </details>

          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium">Rejection</h3>
              {canEdit && (
                <Button size="sm" variant="secondary" onClick={onAddRejects}>
                  Add rejection
                </Button>
              )}
            </div>
            {card.rejects.length === 0 ? (
              <p className="text-muted-foreground text-sm">No entries.</p>
            ) : (
              <ul className="divide-y text-sm">
                {card.rejects.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-3 py-1.5">
                    <span>
                      {formatCount(entry.quantity)}
                      {entry.reason ? `, ${entry.reason}` : ''}
                      {entry.operator ? `, made by ${entry.operator}` : ''}
                      <span className="text-muted-foreground block text-xs">
                        {formatDateTime(entry.at)}
                        {entry.by ? ` by ${entry.by}` : ''}
                      </span>
                    </span>
                    {canEdit && (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Delete ${entry.quantity} rejected`}
                        onClick={() => setDeleting(entry)}
                      >
                        <TrashIcon aria-hidden="true" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {card.changes.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">Who changed what</summary>
              <ul className="divide-y pt-2 text-sm">
                {card.changes
                  .filter((change) => change.value !== null)
                  .map((change) => (
                    <li
                      key={`${change.key}-${change.at.getTime()}`}
                      className="flex justify-between gap-3 py-1.5"
                    >
                      <span>
                        {change.label}: {change.value}
                      </span>
                      <span className="text-muted-foreground text-right text-xs">
                        {change.by ?? 'Machine'}
                        <span className="block">{formatDateTime(change.at)}</span>
                      </span>
                    </li>
                  ))}
              </ul>
            </details>
          )}

          {canEdit && (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive justify-self-start"
              onClick={() => setConfirmDelete(true)}
            >
              Delete job
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          remove.mutate(card.id, {
            onSuccess: () => setConfirmDelete(false),
            onError: (cause) => toastError("Couldn't delete the job", cause),
          })
        }
        title={`Delete the job on ${card.device_name}?`}
        description="Its details and rejects are also removed from the machine's history."
        confirmLabel="Delete job"
        destructive
        isPending={remove.isPending}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(undefined)}
        onConfirm={() => {
          if (deleting) {
            removeReject.mutate(
              { id: card.id, rejectId: deleting.id },
              {
                onSuccess: () => {
                  toast({ variant: 'success', title: 'Entry deleted' });
                  setDeleting(undefined);
                },
                onError: (cause) => toastError("Couldn't delete the entry", cause),
              },
            );
          }
        }}
        title={`Delete ${formatCount(deleting?.quantity ?? 0)} rejected pieces?`}
        description="They are removed from this job's count."
        confirmLabel="Delete entry"
        destructive
        isPending={removeReject.isPending}
      />
    </details>
  );
}
