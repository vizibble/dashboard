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

/** A unit is saved as two fields, so it is only a kind on this form. */
export type FieldKind = ParameterKind | 'unit';

/** What each number a device sends means, which decides how a period of them is worked out. */
export type NumberMeaning = 'measurement' | 'amount' | 'total';

type CustomParameterFormOptions = {
  initialLabel: string;
  deviceKey?: string;
  initialType?: MetricDataType;
  takenKeys: Set<string>;
  onCreated: (parameter: TemplateParameterInput) => void;
};

/** State and save flow for creating a custom catalogue parameter. The key is generated from the name. */
export function useCustomParameterForm({
  initialLabel,
  deviceKey,
  initialType = 'number',
  takenKeys,
  onCreated,
}: CustomParameterFormOptions) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync, isPending } = useCreateParameter(organisation.id);

  const [label, setLabel] = useState(initialLabel);

  // Never shown to the user.
  const key = deviceKey ?? toParameterKey(label);

  const [symbol, setSymbol] = useState('');

  const [unit, setUnit] = useState('');

  const [dataType, setDataTypeState] = useState<MetricDataType>(initialType);

  const [meaning, setMeaning] = useState<NumberMeaning>('measurement');

  const [addsUp, setAddsUp] = useState(false);

  const [baseId, setBaseId] = useState('');

  const [listId, setListId] = useState('');

  const [rules, setRules] = useState(NO_RULES);

  const { data: catalogue = [] } = useFetchParameters(organisation.id);

  /** What a unit can be counted from, and the job lists that can hold its number. */
  const bases = catalogue.filter((field) => field.is_counter || field.adds_up);

  const lists = catalogue.filter((field) => field.uses_list && field.recorded_on === 'device');

  const base = bases.find((field) => field.id === baseId) ?? bases.find((field) => takenKeys.has(field.key));

  const list = lists.find((field) => field.id === listId) ?? lists.find((field) => field.key === 'item');

  const [kind, setKindState] = useState<FieldKind>('reading');

  const [formula, setFormula] = useState('');

  const [error, setError] = useState<string | null>(null);

  /** Context is text or a number, without a unit. */
  const setKind = (next: FieldKind) => {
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
    if (kind === 'unit') {
      if (!base || !list) {
        setError(base ? 'Choose where the number is set.' : 'Choose what it is counted from.');

        return;
      }
      await add({ label: label.trim(), base_id: base.id, filled_by: list.id });

      return;
    }
    const isNumber = dataType === 'number' || dataType === 'integer';

    await add({
      key,
      label: label.trim(),
      kind,
      data_type: dataType,
      symbol: kind === 'reading' ? symbol.trim() || null : null,
      unit: kind === 'reading' ? unit.trim() || null : null,
      is_counter: kind === 'reading' && isNumber && meaning === 'total',
      adds_up: isNumber && (kind === 'calculated' ? addsUp : kind === 'reading' && meaning === 'amount'),
      formula: kind === 'calculated' ? formula.trim() : null,
      recorded_on: kind === 'context' ? rules.recorded_on : 'device',
      uses_list: kind === 'context' && dataType === 'string' && rules.uses_list,
      starts_job: kind === 'context' && rules.starts_job,
      filled_by: kind === 'context' ? rules.filled_by : null,
    });
  };

  const add = async (values: Parameters<typeof mutateAsync>[0]) => {
    try {
      const definition = await mutateAsync(values);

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
    meaning,
    setMeaning,
    addsUp,
    setAddsUp,
    bases,
    base,
    setBaseId,
    lists,
    list,
    setListId,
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
