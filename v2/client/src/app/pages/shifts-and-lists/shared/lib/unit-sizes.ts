import { evaluateFields, formulaInputs, riseOf } from '@vizibble/shared/formula';
import type { Parameter } from '@vizibble/shared/templates';

/**
 * How much of what the device counts goes into one of each unit, from the numbers typed on an entry:
 * "1 Roll = 2,250 Count". A wrong number shows here before it is saved.
 */
export function unitSizes(catalogue: Parameter[], numbers: Map<string, number | null>) {
  const calculated = catalogue.filter((field) => field.kind === 'calculated');

  const byKey = new Map(catalogue.map((field) => [field.key, field]));

  /** The field the device sends that this one is counted from in the end. */
  const rootOf = (field: Parameter, seen = new Set<string>()): Parameter | undefined => {
    if (field.kind === 'reading' || seen.has(field.key)) {
      return field.kind === 'reading' ? field : undefined;
    }
    seen.add(field.key);

    return formulaInputs(field.formula ?? '')
      .flatMap(({ key }) => byKey.get(key) ?? [])
      .filter((input) => input.is_counter || input.adds_up)
      .map((input) => rootOf(input, seen))
      .find(Boolean);
  };

  return calculated.flatMap((field) => {
    const root = rootOf(field);

    const uses = formulaInputs(field.formula ?? '').some(({ key }) => numbers.has(key));

    if (!field.adds_up || !root || !uses) {
      return [];
    }
    const one = new Map([...numbers, [root.key, 1], [riseOf(root.key), 1]]);

    const amount = evaluateFields(calculated, one).find(({ key }) => key === field.key)?.value;

    return amount ? [{ key: field.key, unit: field.label, size: 1 / amount, base: root.label }] : [];
  });
}
