import { type RefObject, useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchParameters } from '@/app/pages/templates/shared/hooks/use-template-queries';
import {
  PARAMETER_RESULTS_ID,
  parameterFromDefinition,
  parameterOptionId,
  searchDefinitions,
} from '@/app/pages/templates/shared/lib/parameters';
import type { Parameter, TemplateParameterInput } from '@/app/pages/templates/shared/types';
import { useClickOutside } from '@/app/shared/hooks/use-click-outside';
import { useListboxNavigation } from '@/app/shared/hooks/use-listbox-navigation';

type ParameterSearchOptions = {
  value: TemplateParameterInput[];
  onChange: (parameters: TemplateParameterInput[]) => void;
  /** Clicks outside this element close the results. */
  containerRef: RefObject<HTMLElement | null>;
};

/**
 * Catalogue search for the parameter picker. Returns prop groups ready to spread onto the
 * search input, the results listbox and the custom-parameter dialog.
 */
export function useParameterSearch({ value, onChange, containerRef }: ParameterSearchOptions) {
  const { organisation } = useOrganisationContext();

  const { data: definitions = [], isPending } = useFetchParameters(organisation.id);

  const [query, setQuery] = useState('');

  /** Clicked with nothing typed: every field is listed. */
  const [isBrowsing, setIsBrowsing] = useState(false);

  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const selectedKeys = new Set(value.map(({ key }) => key));

  const trimmedQuery = query.trim();

  const isOpen = isBrowsing || trimmedQuery.length > 0;

  const results = isOpen ? searchDefinitions(definitions, trimmedQuery, selectedKeys) : [];

  // "Speed" must be creatable even when "Spindle speed" matches.
  const canCreate =
    trimmedQuery.length > 0 &&
    !results.some((result) => result.label.toLowerCase() === trimmedQuery.toLowerCase());

  const optionCount = isOpen ? results.length + (canCreate ? 1 : 0) : 0;

  const add = (parameter: TemplateParameterInput) => {
    if (selectedKeys.has(parameter.key)) {
      return;
    }

    onChange([...value, parameter]);
    clear();
  };

  const select = (definition: Parameter) => add(parameterFromDefinition(definition));

  const openCustomDialog = () => setIsDialogOpen(true);

  const { highlightedIndex, resetHighlight, handleKeyDown } = useListboxNavigation({
    optionCount,
    onEscape: clear,
    onSelect: (index) => {
      const definition = results[index];

      if (index === results.length) {
        openCustomDialog();
      } else if (definition) {
        select(definition);
      }
    },
  });

  function clear() {
    setQuery('');
    setIsBrowsing(false);
    resetHighlight();
  }

  useClickOutside(containerRef, clear, isOpen);

  return {
    isOpen,

    inputProps: {
      role: 'combobox',
      value: query,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        setQuery(event.target.value);
        resetHighlight();
      },
      onClick: () => setIsBrowsing(true),
      onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'ArrowDown') {
          setIsBrowsing(true);
        }
        handleKeyDown(event);
      },
      onClear: clear,
      'aria-autocomplete': 'list',
      'aria-expanded': isOpen,
      'aria-controls': PARAMETER_RESULTS_ID,
      'aria-activedescendant': highlightedIndex >= 0 ? parameterOptionId(highlightedIndex) : undefined,
    } as const,

    listbox: {
      results,
      canCreate,
      query: trimmedQuery,
      highlightedIndex,
      isPending,
      onSelect: select,
      onCreateCustom: openCustomDialog,
    },

    dialogProps: {
      open: isDialogOpen,
      onOpenChange: setIsDialogOpen,
      initialLabel: trimmedQuery,
      takenKeys: selectedKeys,
      onCreated: add,
    },

    setRequired: (key: string, required: boolean) =>
      onChange(value.map((parameter) => (parameter.key === key ? { ...parameter, required } : parameter))),

    remove: (key: string) => onChange(value.filter((parameter) => parameter.key !== key)),
  };
}
