import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { canBeRequired } from '@vizibble/shared/context';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { EditFieldDialog } from '@/app/pages/templates/shared/components/edit-field-dialog';
import { ParameterLabel } from '@/app/pages/templates/shared/components/parameter-label';
import { useParameterSearchContext } from '@/app/pages/templates/shared/context/parameter-search-context';
import { useFetchParameters } from '@/app/pages/templates/shared/hooks/use-template-queries';
import { DETAIL_GROUPS } from '@/app/pages/templates/shared/lib/parameters';
import type { Parameter, TemplateParameterInput } from '@/app/pages/templates/shared/types';
import { CheckboxField } from '@/app/shared/components/builder/checkbox-field';
import { Button } from '@/app/shared/components/ui/button';

export function SelectedParameterList({ parameters }: { parameters: TemplateParameterInput[] }) {
  const { disabled, setRequired, remove: onRemove } = useParameterSearchContext();

  const { organisation } = useOrganisationContext();

  const { data: catalogue = [] } = useFetchParameters(organisation.id);

  const [editing, setEditing] = useState<Parameter>();

  if (parameters.length === 0) {
    return (
      <div className="border-border/80 text-muted-foreground flex flex-col items-center justify-center rounded-lg border border-dashed px-4 py-8 text-center">
        <p className="text-sm font-medium">Nothing selected</p>
        <p className="text-muted-foreground/80 mt-0.5 text-xs">Search above, or create your own.</p>
      </div>
    );
  }

  const groups = [
    { title: 'Device readings', items: parameters.filter((parameter) => parameter.kind === 'reading') },
    { title: 'Calculated', items: parameters.filter((parameter) => parameter.kind === 'calculated') },
    ...DETAIL_GROUPS.map(({ recordedOn, title }) => ({
      title,
      items: parameters.filter(
        (parameter) => parameter.kind === 'context' && parameter.recorded_on === recordedOn,
      ),
    })),
  ].filter((group) => group.items.length > 0);

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group.title} className="space-y-2">
          <h3 className="text-sm font-medium">
            {group.title} ({group.items.length})
          </h3>
          <div className="surface overflow-hidden">
            <ul className="divide-border/60 divide-y">
              {group.items.map((parameter) => {
                // The catalogue has the latest name, also just after an edit.
                const definition = catalogue.find((item) => item.key === parameter.key);

                const { label, symbol, unit } = definition ?? parameter;

                return (
                  <li
                    key={parameter.key}
                    className="hover:bg-muted/30 flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors"
                  >
                    <ParameterLabel label={label} symbol={symbol} unit={unit} className="flex-1" />

                    {canBeRequired(parameter) && (
                      <CheckboxField
                        id={`required-${parameter.key}`}
                        className="w-auto shrink-0"
                        checked={parameter.required ?? false}
                        onCheckedChange={(checked) => setRequired(parameter.key, checked)}
                        disabled={disabled}
                      >
                        Required<span className="sr-only">: {label}</span>
                      </CheckboxField>
                    )}

                    {definition && !definition.is_built_in && (
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="text-muted-foreground shrink-0"
                        aria-label={`Edit ${label}`}
                        disabled={disabled}
                        onClick={() => setEditing(definition)}
                      >
                        <PencilSimpleIcon size={14} aria-hidden="true" />
                      </Button>
                    )}

                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive shrink-0 transition-colors"
                      aria-label={`Remove ${parameter.label}`}
                      disabled={disabled}
                      onClick={() => onRemove(parameter.key)}
                    >
                      <TrashIcon size={14} aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ))}
      {editing && <EditFieldDialog field={editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}
