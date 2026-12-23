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
  updateCatalogueEntryQuery,
  updateTemplateQuery,
} from '@/models/templates.models';
import { canBeRequired, type RecordedOn } from '@vizibble/shared/context';
import { validateFormula } from '@vizibble/shared/formula';
import {
  contextRulesProblem,
  createParameterSchema,
  createTemplateSchema,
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

  return resolved.map(({ parameterId, required }) => ({ parameterId, required }));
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

/** A key is filled in from a list recorded in the same place, and never, however far the chain goes, from itself. */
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

  const created = await insertCatalogueEntryQuery({
    organizationId: organisationId,
    key: values.key,
    label: values.label,
    kind: values.is_counter ? 'counter' : values.kind,
    dataType: values.data_type,
    unit: values.unit ?? null,
    symbol: values.symbol ?? null,
    formula: values.formula ?? null,
    recordedOn: values.recorded_on,
    usesList: values.uses_list,
    startsJob: values.starts_job,
    filledById: values.filled_by,
  });

  return sendData(res, created, 201, parameterSchema);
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

  if (calculated && !(values.formula && validateFormula(values.formula).valid)) {
    throw new ApiError(400, 'The formula is not valid. Use field keys, numbers, + - * / and brackets.');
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
    usesList: rules.uses_list,
    startsJob: rules.starts_job,
    filledById: rules.filled_by,
  });
  const [updated] = await findCatalogueEntriesQuery([id], organisationId);

  return sendData(res, updated, 200, parameterSchema);
}
