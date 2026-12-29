import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermission } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import type { DeviceInput } from '@/app/pages/devices/shared/types';
import { CustomParameterDialog } from '@/app/pages/templates/shared/components/custom-parameter-dialog';
import { useReplaceTemplateParameters } from '@/app/pages/templates/shared/hooks/use-template-mutations';
import {
  useFetchParameters,
  useFetchTemplate,
} from '@/app/pages/templates/shared/hooks/use-template-queries';
import {
  isValidParameterKey,
  parameterFromDefinition,
  toParameterInput,
} from '@/app/pages/templates/shared/lib/parameters';
import type { MetricDataType, TemplateParameterInput } from '@/app/pages/templates/shared/types';
import { Button } from '@/app/shared/components/ui/button';
import { toast, toastError } from '@/app/shared/hooks/use-toast';

/** "oil_temp" → "Oil temp": a first name for what the device sends. */
function toLabel(name: string) {
  const words = name.replace(/[_.-]+/g, ' ').trim();

  return words.charAt(0).toUpperCase() + words.slice(1);
}

function typeOf(input: DeviceInput): MetricDataType {
  if (input.value_boolean !== null) {
    return 'boolean';
  }

  return input.value_text === null ? 'number' : 'string';
}

/** Adds an input the template doesn't have yet, under the exact name the device sends. */
export function AddInputButton({ input, templateId }: { input: DeviceInput; templateId: string }) {
  const { organisation } = useOrganisationContext();

  const canUpdate = usePermission({ template: ['update'] });

  const { data: template } = useFetchTemplate(organisation.id, templateId);

  const { data: catalogue } = useFetchParameters(organisation.id);

  const replace = useReplaceTemplateParameters(organisation.id);

  const [creating, setCreating] = useState(false);

  if (
    !canUpdate ||
    !template ||
    !catalogue ||
    !isValidParameterKey(input.name) ||
    template.parameters.some((parameter) => parameter.key === input.name)
  ) {
    return null;
  }
  const known = catalogue.find((parameter) => parameter.key === input.name);

  const add = (parameter: TemplateParameterInput) =>
    replace.mutate(
      { templateId, parameters: [...template.parameters.map(toParameterInput), parameter] },
      {
        onSuccess: () =>
          toast({
            variant: 'success',
            title: `${parameter.label} added to ${template.name}`,
            description: 'It is saved from the next reading on.',
          }),
        onError: (cause) => toastError("Couldn't add it to the template", cause),
      },
    );

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={`Add ${input.name} to template`}
        loading={replace.isPending}
        onClick={() => (known ? add(parameterFromDefinition(known)) : setCreating(true))}
      >
        Add to template
      </Button>
      {creating && (
        <CustomParameterDialog
          open
          onOpenChange={setCreating}
          initialLabel={toLabel(input.name)}
          deviceKey={input.name}
          initialType={typeOf(input)}
          takenKeys={new Set(template.parameters.map(({ key }) => key))}
          onCreated={add}
        />
      )}
    </>
  );
}
