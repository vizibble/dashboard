import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useCreateParameter } from '@/app/pages/templates/shared/hooks/use-template-mutations';
import { useFetchParameters } from '@/app/pages/templates/shared/hooks/use-template-queries';
import {
  isMetricDataType,
  isValidParameterKey,
  NO_RULES,
  parameterFromDefinition,
  toParameterKey,
} from '@/app/pages/templates/shared/lib/parameters';
import type { ParameterKind } from '@vizibble/shared/templates';

import type { MetricDataType, TemplateParameterInput } from '@/app/pages/templates/shared/types';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

type CustomParameterFormOptions = {
  initialLabel: string;
  takenKeys: Set<string>;
  onCreated: (parameter: TemplateParameterInput) => void;
};

/** State and save flow for creating a custom catalogue parameter. The key is generated from the name. */
export function useCustomParameterForm({ initialLabel, takenKeys, onCreated }: CustomParameterFormOptions) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync, isPending } = useCreateParameter(organisation.id);

  const [label, setLabelState] = useState(initialLabel);

  // The key is derived from the label and never shown to the user.
  const [key, setKeyState] = useState(toParameterKey(initialLabel));

  const [symbol, setSymbol] = useState('');

  const [unit, setUnit] = useState('');

  const [dataType, setDataTypeState] = useState<MetricDataType>('number');

  const [isCounter, setCounter] = useState(false);

  const [rules, setRules] = useState(NO_RULES);

  const { data: catalogue = [] } = useFetchParameters(organisation.id);

  const [kind, setKindState] = useState<ParameterKind>('reading');

  const [formula, setFormula] = useState('');

  const [error, setError] = useState<string | null>(null);

  const setLabel = (next: string) => {
    setLabelState(next);
    setKeyState(toParameterKey(next));
  };

  /** Context is text or a number, without a unit. */
  const setKind = (next: ParameterKind) => {
    setKindState(next);
    if (next === 'context' && dataType !== 'number') {
      setDataTypeState('string');
    }
    if (next === 'calculated') {
      setDataTypeState('number');
    }
  };

  const setDataType = (next: string) => {
    if (isMetricDataType(next)) {
      setDataTypeState(next);
    }
  };

  const save = async () => {
    if (!label.trim()) {
      setError('Enter a name.');

      return;
    }
    if (!isValidParameterKey(key)) {
      setError('The name must start with a letter and use only letters, numbers, spaces, or punctuation.');

      return;
    }
    if (takenKeys.has(key)) {
      setError(`This template already has a field with that name.`);

      return;
    }
    if (kind === 'calculated' && !formula.trim()) {
      setError('Enter a formula.');

      return;
    }
    try {
      const definition = await mutateAsync({
        key,
        label: label.trim(),
        kind,
        data_type: dataType,
        symbol: kind === 'reading' ? symbol.trim() || null : null,
        unit: kind === 'reading' ? unit.trim() || null : null,
        is_counter: kind === 'reading' && isCounter && (dataType === 'number' || dataType === 'integer'),
        formula: kind === 'calculated' ? formula.trim() : null,
        recorded_on: kind === 'context' ? rules.recorded_on : 'device',
        uses_list: kind === 'context' && dataType === 'string' && rules.uses_list,
        starts_job: kind === 'context' && rules.starts_job,
        filled_by: kind === 'context' ? rules.filled_by : null,
      });

      toast({ variant: 'success', title: 'Field added' });
      onCreated(parameterFromDefinition(definition));
    } catch (cause: unknown) {
      setError(getErrorMessage(cause, "Couldn't add the field."));
    }
  };

  return {
    kind,
    setKind,
    label,
    setLabel,
    symbol,
    setSymbol,
    unit,
    setUnit,
    dataType,
    setDataType,
    isCounter,
    setCounter,
    rules,
    setRules,
    catalogue,
    formula,
    setFormula,
    error,
    isPending,
    save,
  };
}
