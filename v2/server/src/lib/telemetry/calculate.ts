import { evaluateFields, formulaInputs, riseOf } from '@vizibble/shared/formula';

export type CalculatedField = { key: string; formula: string | null };

/** One number at one moment: a reading, or a job value that holds until its next change. */
type Value<T> = { key: string; at: number; value: T };

/** Every field a set of calculated ones needs, following those that use each other. */
export function inputsOf(fields: CalculatedField[]) {
  const calculated = new Set(fields.map((field) => field.key));

  const inputs = fields.flatMap((field) => formulaInputs(field.formula ?? ''));

  return {
    keys: [...new Set(inputs.map((input) => input.key))].filter((key) => !calculated.has(key)),
    rises: [...new Set(inputs.filter((input) => input.rise).map((input) => input.key))],
  };
}

/** The fields that depend on one of `keys`, directly or through another calculated field. */
export function dependingOn(fields: CalculatedField[], keys: Set<string>) {
  const found = new Set<string>();

  // Each pass can only add fields, so it ends.
  for (let before = -1; before !== found.size;) {
    before = found.size;
    for (const { key, formula } of fields) {
      if (formulaInputs(formula ?? '').some((input) => keys.has(input.key) || found.has(input.key))) {
        found.add(key);
      }
    }
  }

  return fields.filter((field) => found.has(field.key));
}

/**
 * Works out the calculated fields at every moment that has readings, with the job values in force then.
 * What is missing leaves the field empty, never zero. `readings` and `context` are oldest first;
 * `previous` holds each running total's last reading before them.
 */
export function calculate(
  fields: CalculatedField[],
  readings: Value<number>[],
  context: Value<number | null>[],
  previous: Map<string, number>,
): Value<number>[] {
  const last = new Map(previous);

  const held = new Map<string, number | null>();

  let next = 0;

  const results: Value<number>[] = [];

  for (const [at, rows] of Map.groupBy(readings, (row) => row.at)) {
    for (let change = context[next]; change && change.at <= at; change = context[++next]) {
      held.set(change.key, change.value);
    }
    const known = new Map<string, number | null>(held);

    for (const { key, value } of rows) {
      const before = last.get(key);

      known.set(key, value);
      // A running total that went down was reset, so it counted from zero.
      known.set(riseOf(key), before === undefined ? null : value >= before ? value - before : value);
      last.set(key, value);
    }
    for (const { key, value } of evaluateFields(fields, known)) {
      if (value !== null) {
        results.push({ key, at, value });
      }
    }
  }

  return results;
}
