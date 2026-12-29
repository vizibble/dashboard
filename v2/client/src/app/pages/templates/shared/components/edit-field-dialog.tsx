import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DetailRulesFields } from '@/app/pages/templates/shared/components/detail-rules-fields';
import { FormulaField } from '@/app/pages/templates/shared/components/formula-field';
import { useUpdateParameter } from '@/app/pages/templates/shared/hooks/use-template-mutations';
import { useFetchParameters } from '@/app/pages/templates/shared/hooks/use-template-queries';
import type { DetailRules } from '@/app/pages/templates/shared/lib/parameters';
import type { Parameter } from '@/app/pages/templates/shared/types';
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
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Fixes the name, unit or formula of a field the organisation created. */
export function EditFieldDialog({ field, onClose }: { field: Parameter; onClose: () => void }) {
  const { organisation } = useOrganisationContext();

  const update = useUpdateParameter(organisation.id);

  const [label, setLabel] = useState(field.label);

  const [unit, setUnit] = useState(field.unit ?? '');

  const [symbol, setSymbol] = useState(field.symbol ?? '');

  const [formula, setFormula] = useState(field.formula ?? '');

  const [rules, setRules] = useState<DetailRules>({
    recorded_on: field.recorded_on,
    uses_list: field.uses_list,
    starts_job: field.starts_job,
    filled_by: field.filled_by,
  });

  const { data: catalogue = [] } = useFetchParameters(organisation.id);

  const numeric = field.data_type === 'number' || field.data_type === 'integer';

  const inputs = [
    { id: 'edit-label', label: 'Name', value: label, set: setLabel, shown: true },
    { id: 'edit-unit', label: 'Unit', value: unit, set: setUnit, shown: numeric },
    { id: 'edit-symbol', label: 'Unit symbol', value: symbol, set: setSymbol, shown: numeric },
  ].filter((input) => input.shown);

  return (
    <Dialog open onOpenChange={(open) => !open && !update.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit {field.label}</DialogTitle>
          <DialogDescription>Changes it on every template that uses it.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            // Dialogs can sit inside another form.
            event.stopPropagation();
            const { recorded_on: _fixed, ...changeable } = rules;

            update.mutate(
              {
                id: field.id,
                values: {
                  label: label.trim(),
                  unit: unit.trim() || null,
                  symbol: symbol.trim() || null,
                  formula: formula.trim() || null,
                  ...changeable,
                },
              },
              {
                onSuccess: () => {
                  toast({ variant: 'success', title: 'Field saved' });
                  onClose();
                },
              },
            );
          }}
        >
          {inputs.map((input) => (
            <Field key={input.id}>
              <FieldLabel htmlFor={input.id} required={input.id === 'edit-label'}>
                {input.label}
              </FieldLabel>
              <Input
                id={input.id}
                // eslint-disable-next-line jsx-a11y/no-autofocus -- first field of the dialog.
                autoFocus={input.id === 'edit-label'}
                value={input.value}
                disabled={update.isPending}
                onChange={(event) => input.set(event.target.value)}
              />
            </Field>
          ))}
          {field.kind === 'calculated' && (
            <FormulaField
              id="edit-formula"
              value={formula}
              onChange={setFormula}
              fields={catalogue}
              disabled={update.isPending}
            />
          )}
          {field.kind === 'context' && (
            <DetailRulesFields
              id={field.id}
              dataType={field.data_type}
              rules={rules}
              onChange={setRules}
              catalogue={catalogue}
              disabled={update.isPending}
            />
          )}
          <FieldError>{update.error ? getErrorMessage(update.error) : undefined}</FieldError>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={update.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={update.isPending} disabled={!label.trim()}>
              Save field
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
