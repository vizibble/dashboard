import type { Request, Response } from 'express';

import { ApiError, body, parse, sendData, uuidParam } from '@/lib/core/http';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { listContextKeysQuery } from '@/models/context.models';
import {
  countActiveDevicesQuery,
  createTemplateQuery,
  findCatalogueEntriesQuery,
  findCatalogueEntryByKeyQuery,
  findTemplateQuery,
  insertCatalogueEntryQuery,
  listCatalogueQuery,
  listParametersQuery,
  listTemplateParametersOfKindQuery,
  listTemplatesQuery,
  removeTemplateQuery,
  replaceParametersQuery,
  saveUnitQuery,
  updateCatalogueEntryQuery,
  updateTemplateQuery,
} from '@/models/templates.models';
import { canBeRequired, type RecordedOn } from '@vizibble/shared/context';
import { formulaInputs, isFormulaKey, riseOf, validateFormula } from '@vizibble/shared/formula';
import {
  contextRulesProblem,
  createParameterSchema,
  createTemplateSchema,
  createUnitSchema,
  parameterSchema,
  replaceTemplateParametersSchema,
  templateSchema,
  templateSummarySchema,
  updateParameterSchema,
  updateTemplateSchema,
  type TemplateParameterRequestInput,
} from '@vizibble/shared/templates';

/**
 * Resolves requested parameters (by id or key) to catalogue entries this organisation can use. One that
 * doesn't say whether it is required stays as it was in `current`.
 */
async function toParameterValues(
  organisationId: string,
  parameters: TemplateParameterRequestInput[],
  current: { parameter_id: string; required: boolean }[] = [],
) {
  const byId = new Map(
    (
      await findCatalogueEntriesQuery(
        parameters.flatMap((p) => (p.parameter_id ? [p.parameter_id] : [])),
        organisationId,
      )
    ).map((entry) => [entry.id, entry]),
  );

  const resolved = await Promise.all(
    parameters.map(async (p) => {
      const entry = p.parameter_id
        ? byId.get(p.parameter_id)
        : p.key && (await findCatalogueEntryByKeyQuery(p.key, organisationId));

      if (!entry) {
        throw new ApiError(400, `Unknown parameter "${p.label ?? p.key ?? p.parameter_id}".`);
      }
      if (
        (p.key !== undefined && entry.key !== p.key) ||
        (p.data_type !== undefined && entry.data_type !== p.data_type) ||
        (p.kind !== undefined && entry.kind !== p.kind)
      ) {
        throw new ApiError(
          400,
          `Parameter "${p.label ?? p.key ?? entry.key}" does not match its definition.`,
        );
      }

      const before = current.find((row) => row.parameter_id === entry.id)?.required ?? false;

      return {
        key: entry.key,
        parameterId: entry.id,
        required: canBeRequired(entry) && (p.required ?? before),
      };
    }),
  );

  const keys = resolved.map((entry) => entry.key);

  if (new Set(keys).size !== keys.length) {
    throw new ApiError(400, 'Each parameter key can only be used once.');
  }

  return withNeeded(
    organisationId,
    resolved.map(({ parameterId, required }) => ({ parameterId, required })),
  );
}

/**
 * Adds what the calculated fields among `values` are worked out from: the fields in their formulas, and
 * the list that fills those in. Without them a formula would never give a value.
 */
async function withNeeded(organisationId: string, values: { parameterId: string; required: boolean }[]) {
  const catalogue = await listCatalogueQuery(organisationId);

  const byId = new Map(catalogue.map((entry) => [entry.id, entry]));

  const byKey = new Map(catalogue.map((entry) => [entry.key, entry]));

  const all = [...values];

  const add = (entry: { id: string } | undefined) => {
    if (entry && !all.some((value) => value.parameterId === entry.id)) {
      all.push({ parameterId: entry.id, required: false });
    }
  };

  // `all` grows while it is read, so what was added brings what it needs in turn.
  for (const { parameterId } of all) {
    for (const { key } of formulaInputs(byId.get(parameterId)?.formula ?? '')) {
      const input = byKey.get(key);

      add(input);
      add(input?.filled_by ? byId.get(input.filled_by) : undefined);
    }
  }

  return all;
}

/** A formula must parse, use fields that exist, and never lead back to its own field. */
async function checkFormula(organisationId: string, key: string, formula: string | null | undefined) {
  if (!formula || !validateFormula(formula).valid) {
    throw new ApiError(400, 'The formula is not valid. Use field keys, numbers, + - * / and brackets.');
  }
  const byKey = new Map((await listCatalogueQuery(organisationId)).map((entry) => [entry.key, entry]));

  const used = formulaInputs(formula).map((input) => input.key);

  for (const name of used) {
    const entry = byKey.get(name);

    if (name === key) {
      throw new ApiError(400, "A field can't be calculated from itself.");
    }
    if (!entry || (entry.data_type !== 'number' && entry.data_type !== 'integer')) {
      throw new ApiError(400, `The formula uses "${name}", which isn't a number field.`);
    }
    for (const { key: inner } of formulaInputs(entry.formula ?? '')) {
      if (!used.includes(inner) || inner === key) {
        used.push(inner);
      }
    }
  }
}

async function templateResponse(templateId: string, organisationId: string) {
  const template = await findTemplateQuery(templateId, organisationId);

  if (!template) {
    throw new ApiError(404, 'Template not found.');
  }
  const [parameters, deviceCount] = await Promise.all([
    listParametersQuery(templateId),
    countActiveDevicesQuery(templateId),
  ]);

  return { ...template, parameters, device_count: deviceCount };
}

export async function listTemplatesController(req: Request, res: Response) {
  return sendData(
    res,
    await listTemplatesQuery(currentOrganisationId(req)),
    200,
    templateSummarySchema.array(),
  );
}

export async function createTemplateController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const values = parse(createTemplateSchema, body(req));

  const parameters = await toParameterValues(organisationId, values.parameters);

  const created = await createTemplateQuery(
    {
      organizationId: organisationId,
      name: values.name,
      description: values.description ?? null,
    },
    parameters,
  );

  return sendData(res, await templateResponse(created.id, organisationId), 201, templateSchema);
}

export async function getTemplateController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const id = uuidParam(req.params.templateId, 'template id');

  return sendData(res, await templateResponse(id, organisationId), 200, templateSchema);
}

export async function updateTemplateController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const id = uuidParam(req.params.templateId, 'template id');

  const values = parse(updateTemplateSchema, body(req));

  const patch: Parameters<typeof updateTemplateQuery>[2] = {};

  if (values.name !== undefined) {
    patch.name = values.name;
  }
  if (values.description !== undefined) {
    patch.description = values.description;
  }
  if (values.run_metric_key !== undefined) {
    patch.runMetricKey = values.run_metric_key;
  }
  if (values.run_rule !== undefined) {
    patch.runRule = values.run_rule;
  }
  if (values.run_threshold !== undefined) {
    patch.runThreshold = values.run_threshold;
  }
  if (values.off_after_minutes !== undefined) {
    patch.offAfterMinutes = values.off_after_minutes;
  }
  if (values.idle_after_minutes !== undefined) {
    patch.idleAfterMinutes = values.idle_after_minutes;
  }

  if (values.output_metric_key !== undefined) {
    const key = values.output_metric_key;

    if (key && !(await listParametersQuery(id)).some((item) => item.key === key && item.adds_up)) {
      throw new ApiError(400, 'Choose a field of this template that adds up, such as kg or pieces.');
    }
    patch.outputMetricKey = key;
  }

  // The running rule is stored as one consistent set: key + rule (+ threshold only for 'above').
  if (patch.runMetricKey !== undefined || patch.runRule !== undefined || patch.runThreshold !== undefined) {
    const current = await findTemplateQuery(id, organisationId);

    if (!current) {
      throw new ApiError(404, 'Template not found.');
    }
    const key = patch.runMetricKey === undefined ? current.run_metric_key : patch.runMetricKey;

    const rule = patch.runRule === undefined ? current.run_rule : patch.runRule;

    const threshold = patch.runThreshold === undefined ? current.run_threshold : patch.runThreshold;

    if (key && patch.runMetricKey !== undefined) {
      const readings = await listTemplateParametersOfKindQuery(id, 'reading');

      if (!readings.some((reading) => reading.key === key)) {
        throw new ApiError(400, 'Choose a reading of this template.');
      }
    }
    if (!key || !rule) {
      Object.assign(patch, { runMetricKey: null, runRule: null, runThreshold: null });
    } else if (rule === 'changes') {
      Object.assign(patch, { runMetricKey: key, runRule: rule, runThreshold: null });
    } else if (threshold === null) {
      throw new ApiError(400, 'Enter the value the reading must be above.');
    } else {
      Object.assign(patch, { runMetricKey: key, runRule: rule, runThreshold: threshold });
    }
  }

  const updated = await updateTemplateQuery(id, organisationId, patch);

  if (!updated) {
    throw new ApiError(404, 'Template not found.');
  }

  return sendData(res, await templateResponse(id, organisationId), 200, templateSchema);
}

export async function replaceTemplateParametersController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const id = uuidParam(req.params.templateId, 'template id');

  const values = parse(replaceTemplateParametersSchema, body(req));

  const current = await findTemplateQuery(id, organisationId);

  if (!current) {
    throw new ApiError(404, 'Template not found.');
  }
  await replaceParametersQuery(
    id,
    await toParameterValues(organisationId, values.parameters, await listParametersQuery(id)),
  );

  // Without its reading the running rule would show every device as off.
  const readings = await listTemplateParametersOfKindQuery(id, 'reading');

  if (current.run_metric_key && !readings.some((reading) => reading.key === current.run_metric_key)) {
    await updateTemplateQuery(id, organisationId, { runMetricKey: null, runRule: null, runThreshold: null });
  }
  if (
    current.output_metric_key &&
    !(await listParametersQuery(id)).some((item) => item.key === current.output_metric_key)
  ) {
    await updateTemplateQuery(id, organisationId, { outputMetricKey: null });
  }

  return sendData(res, await templateResponse(id, organisationId), 200, templateSchema);
}

export async function deleteTemplateController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const id = uuidParam(req.params.templateId, 'template id');

  if (!(await findTemplateQuery(id, organisationId))) {
    throw new ApiError(404, 'Template not found.');
  }
  const devices = await countActiveDevicesQuery(id);

  if (devices > 0) {
    throw new ApiError(
      409,
      `This template is used by ${devices} device${devices === 1 ? '' : 's'}. Move or delete them first.`,
    );
  }
  await removeTemplateQuery(id, organisationId);

  return res.status(204).send();
}

export async function listParametersController(req: Request, res: Response) {
  return sendData(res, await listCatalogueQuery(currentOrganisationId(req)), 200, parameterSchema.array());
}

/** A key is filled in from a list recorded in the same place, and never from itself, however long the chain. */
async function checkSource(
  organisationId: string,
  id: string | null,
  { filled_by: sourceId, recorded_on: recordedOn }: { filled_by: string | null; recorded_on: RecordedOn },
) {
  if (!sourceId) {
    return;
  }
  const keys = new Map((await listContextKeysQuery(organisationId)).map((key) => [key.id, key]));

  const source = keys.get(sourceId);

  if (!source?.uses_list || source.recorded_on !== recordedOn) {
    throw new ApiError(400, 'A detail can only be filled in from a list on the same form.');
  }
  for (let next: string | null | undefined = sourceId; next; next = keys.get(next)?.filled_by) {
    if (next === id) {
      throw new ApiError(400, 'These details would fill each other in.');
    }
  }
}

export async function createParameterController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const values = parse(createParameterSchema, body(req));

  if (await findCatalogueEntryByKeyQuery(values.key, organisationId)) {
    throw new ApiError(409, `A parameter with key "${values.key}" already exists.`);
  }
  await checkSource(organisationId, null, values);
  if (values.kind === 'calculated') {
    await checkFormula(organisationId, values.key, values.formula);
  }

  const created = await insertCatalogueEntryQuery({
    organizationId: organisationId,
    key: values.key,
    label: values.label,
    kind: values.is_counter ? 'counter' : values.kind,
    dataType: values.data_type,
    unit: values.unit ?? null,
    symbol: values.symbol ?? null,
    formula: values.formula ?? null,
    addsUp: values.adds_up,
    recordedOn: values.recorded_on,
    usesList: values.uses_list,
    startsJob: values.starts_job,
    filledById: values.filled_by,
  });

  return sendData(res, created, 201, parameterSchema);
}

/** Letters and digits of the name; one without Latin letters gets a number, as the key is never shown. */
function unitKey(label: string) {
  const key = label
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+|_+$/g, '')
    .slice(0, 80);

  return (
    key ||
    `unit_${[...label].reduce((hash, letter) => (hash * 31 + (letter.codePointAt(0) ?? 0)) >>> 0, 7).toString(36)}`
  );
}

/** Adds a unit (kg, piece, box): how much of its base goes into one, set per list entry, and the amount. */
export async function createUnitController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const values = parse(createUnitSchema, body(req));

  const catalogue = await listCatalogueQuery(organisationId);

  const base = catalogue.find((entry) => entry.id === values.base_id);

  const list = catalogue.find((entry) => entry.id === values.filled_by);

  if (!base || !(base.is_counter || base.adds_up) || !isFormulaKey(base.key)) {
    throw new ApiError(400, 'A unit is counted from a field that adds up, such as a count or another unit.');
  }
  if (!list?.uses_list || list.recorded_on !== 'device') {
    throw new ApiError(400, 'Choose a job list, such as Item, that sets how many go into one.');
  }
  const key = unitKey(values.label);

  const sizeKey = `${key}_size`;

  const existing = catalogue.find((entry) => entry.key === key);

  const size = catalogue.find((entry) => entry.key === sizeKey);

  const canReplace = values.replace && existing?.kind === 'calculated' && !existing.is_built_in;

  if (existing && !canReplace) {
    throw new ApiError(409, `There is already a field called ${existing.label}.`);
  }
  if (size && (size.kind !== 'context' || size.data_type !== 'number' || size.is_built_in)) {
    throw new ApiError(409, `There is already a field called ${size.label}.`);
  }
  // Roll from kg while kg comes from roll would never give a value.
  for (const from = [base.key]; from.length > 0;) {
    const next = from.pop();

    if (next === key) {
      throw new ApiError(400, "A unit can't be counted from itself.");
    }
    from.push(
      ...formulaInputs(catalogue.find((entry) => entry.key === next)?.formula ?? '').map(
        (input) => input.key,
      ),
    );
  }

  const saved = await saveUnitQuery(
    organisationId,
    { key: sizeKey, label: `${base.label} in 1 ${values.label}`, filledById: list.id, reuse: Boolean(size) },
    {
      id: existing?.id ?? null,
      key,
      label: values.label,
      formula: `${base.is_counter ? riseOf(base.key) : base.key} / ${sizeKey}`,
    },
  );

  return sendData(res, saved, 201, parameterSchema);
}

export async function updateParameterController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const id = uuidParam(req.params.parameterId, 'field id');

  const values = parse(updateParameterSchema, body(req));

  const [current] = await findCatalogueEntriesQuery([id], organisationId);

  if (!current || current.is_built_in) {
    throw new ApiError(404, 'Only fields your organisation created can be changed.');
  }
  const calculated = current.kind === 'calculated';

  if (calculated) {
    await checkFormula(organisationId, current.key, values.formula);
  }
  const rules = {
    recorded_on: current.recorded_on,
    uses_list: values.uses_list ?? current.uses_list,
    starts_job: values.starts_job ?? current.starts_job,
    filled_by: values.filled_by === undefined ? current.filled_by : values.filled_by,
  };

  const problem = contextRulesProblem({ ...rules, kind: current.kind, data_type: current.data_type });

  if (problem) {
    throw new ApiError(400, problem);
  }
  await checkSource(organisationId, id, rules);
  if (!rules.uses_list) {
    const filled = (await listContextKeysQuery(organisationId)).find((key) => key.filled_by === id);

    if (filled) {
      throw new ApiError(409, `${filled.label} is filled in from this list. Change that first.`);
    }
  }
  await updateCatalogueEntryQuery(id, organisationId, {
    label: values.label,
    unit: values.unit ?? null,
    symbol: values.symbol ?? null,
    formula: calculated ? values.formula : null,
    addsUp: values.adds_up ?? current.adds_up,
    usesList: rules.uses_list,
    startsJob: rules.starts_job,
    filledById: rules.filled_by,
  });
  const [updated] = await findCatalogueEntriesQuery([id], organisationId);

  return sendData(res, updated, 200, parameterSchema);
}
