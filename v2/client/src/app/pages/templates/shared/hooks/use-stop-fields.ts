import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchParameters } from '@/app/pages/templates/shared/hooks/use-template-queries';
import { parameterFromDefinition, toParameterInput } from '@/app/pages/templates/shared/lib/parameters';
import type { Parameter, Template, TemplateParameterInput } from '@/app/pages/templates/shared/types';

/** What a template asks for when its devices stop: every stop field there is, ticked or not. */
export function useStopFields(template: Template) {
  const { organisation } = useOrganisationContext();

  const { data: catalogue = [], isPending } = useFetchParameters(organisation.id);

  /** Only what was clicked; the rest keeps its starting tick. */
  const [clicked, setClicked] = useState<Record<string, boolean>>({});

  const inTemplate = (id: string) => template.parameters.some((item) => item.parameter_id === id);

  // The built-in fields start ticked when tracking is first set up; after that, as the template has them.
  const startsTicked = ({ id, is_built_in }: Parameter) =>
    inTemplate(id) || (is_built_in && template.run_rule === null);

  const fields = catalogue
    .filter((item) => item.recorded_on === 'stop')
    .map((definition) => ({ definition, ticked: clicked[definition.id] ?? startsTicked(definition) }));

  /** The template's fields with the ticks applied, or null when nothing changes. */
  const changedParameters = (): TemplateParameterInput[] | null => {
    const removed = new Set(fields.flatMap(({ definition, ticked }) => (ticked ? [] : [definition.id])));

    const added = fields.filter(({ definition, ticked }) => ticked && !inTemplate(definition.id));

    const kept = template.parameters.filter((item) => !removed.has(item.parameter_id));

    if (added.length === 0 && kept.length === template.parameters.length) {
      return null;
    }

    return [
      ...kept.map(toParameterInput),
      ...added.map(({ definition }) => ({ ...parameterFromDefinition(definition), required: true })),
    ];
  };

  return {
    fields,
    isPending,
    setTicked: (id: string, ticked: boolean) => setClicked((current) => ({ ...current, [id]: ticked })),
    changedParameters,
  };
}
