import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useStopFields } from '@/app/pages/templates/shared/hooks/use-stop-fields';
import { useTemplateActions } from '@/app/pages/templates/shared/hooks/use-template-actions';
import {
  useReplaceTemplateParameters,
  useUpdateTemplate,
} from '@/app/pages/templates/shared/hooks/use-template-mutations';
import { useFetchTemplate } from '@/app/pages/templates/shared/hooks/use-template-queries';
import type { Template } from '@/app/pages/templates/shared/types';
import { CheckboxField } from '@/app/shared/components/builder/checkbox-field';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

const NONE = 'none';

type Rule = 'changes' | 'above';

/** Running rule dialog. Opened by ?action=rule&id=... in the URL. */
export function RunRuleDialog() {
  const { organisation } = useOrganisationContext();

  const { action, targetId, closeDialog } = useTemplateActions();

  const { data: template } = useFetchTemplate(
    organisation.id,
    action === 'rule' ? (targetId ?? undefined) : undefined,
  );

  return template ? <RunRuleForm key={template.id} template={template} onClose={closeDialog} /> : null;
}

function RunRuleForm({ template, onClose }: { template: Template; onClose: () => void }) {
  const { organisation } = useOrganisationContext();

  const readings = template.parameters.filter(
    (item) => item.kind === 'reading' && item.data_type !== 'string',
  );

  const [metricKey, setMetricKey] = useState(template.run_metric_key ?? NONE);

  const [rule, setRule] = useState<Rule>(template.run_rule ?? 'changes');

  const [threshold, setThreshold] = useState(String(template.run_threshold ?? 0));

  // What it makes can be counted in anything that adds up: pieces, kg, metres.
  const outputs = template.parameters.filter((item) => item.adds_up);

  const [output, setOutput] = useState(template.output_metric_key ?? NONE);

  const [idleAfter, setIdleAfter] = useState(String(template.idle_after_minutes));

  const [offAfter, setOffAfter] = useState(String(template.off_after_minutes));

  const { openParameters } = useTemplateActions();

  const stopFields = useStopFields(template);

  const updateTemplate = useUpdateTemplate(organisation.id);

  const replaceParameters = useReplaceTemplateParameters(organisation.id);

  const isPending = updateTemplate.isPending || replaceParameters.isPending;

  const error = replaceParameters.error ?? updateTemplate.error;

  const isOff = metricKey === NONE;

  // An on/off reading only changes when switched, so "counting up" would show it idle all shift.
  const isSwitch = readings.find((item) => item.key === metricKey)?.data_type === 'boolean';

  // An on/off reading is running while it is on.
  let savedRule: Rule | null = rule;

  let savedThreshold: number | null = rule === 'above' ? Number(threshold) || 0 : null;

  if (isOff) {
    savedRule = null;
    savedThreshold = null;
  } else if (isSwitch) {
    savedRule = 'above';
    savedThreshold = 0.5;
  }

  const needsValue = !isOff && !isSwitch && rule === 'above';

  const thresholdError =
    needsValue && (threshold.trim() === '' || !Number.isFinite(Number(threshold))) ? 'Enter a number.' : null;

  const minutes = Number(offAfter);

  const offAfterError =
    !isOff && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440)
      ? 'Enter minutes from 1 to 1440.'
      : null;

  const idleMinutes = Number(idleAfter);

  const idleAfterError =
    !isOff && !(Number.isInteger(idleMinutes) && idleMinutes >= 1 && idleMinutes <= 1440)
      ? 'Enter minutes from 1 to 1440.'
      : null;

  const save = async () => {
    try {
      const parameters = isOff ? null : stopFields.changedParameters();

      if (parameters) {
        await replaceParameters.mutateAsync({ templateId: template.id, parameters });
      }
      await updateTemplate.mutateAsync({
        templateId: template.id,
        values: {
          run_metric_key: isOff ? null : metricKey,
          run_rule: savedRule,
          run_threshold: savedThreshold,
          off_after_minutes: isOff ? template.off_after_minutes : minutes,
          idle_after_minutes: isOff ? template.idle_after_minutes : idleMinutes,
          output_metric_key: isOff || output === NONE ? null : output,
        },
      });
      toast({ variant: 'success', title: 'Running rule saved' });
      onClose();
    } catch {
      // Shown in the form.
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>When is it running?</DialogTitle>
          <DialogDescription>Used to work out running time, stops and OEE.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (thresholdError || idleAfterError || offAfterError) {
              return;
            }
            void save();
          }}
        >
          <Field>
            <FieldLabel htmlFor="run-metric">Which reading shows it is working?</FieldLabel>
            <Select value={metricKey} disabled={isPending} onValueChange={setMetricKey}>
              <SelectTrigger id="run-metric" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Don&apos;t track running</SelectItem>
                {readings.map((item) => (
                  <SelectItem key={item.key} value={item.key}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {readings.length === 0 && (
              <Button
                type="button"
                variant="link"
                className="justify-self-start px-0"
                onClick={() => openParameters(template.id)}
              >
                Add what the device sends first
              </Button>
            )}
          </Field>
          {!isOff && !isSwitch && (
            <Field>
              <FieldLabel htmlFor="run-rule">It is running when this reading</FieldLabel>
              <Select value={rule} disabled={isPending} onValueChange={(next) => setRule(next as Rule)}>
                <SelectTrigger id="run-rule" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="changes">Keeps counting up</SelectItem>
                  <SelectItem value="above">Is above a value</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
          {!isOff && !isSwitch && rule === 'above' && (
            <Field>
              <FieldLabel htmlFor="run-threshold" required>
                Value
              </FieldLabel>
              <Input
                id="run-threshold"
                type="number"
                value={threshold}
                disabled={isPending}
                onChange={(event) => setThreshold(event.target.value)}
              />
              <FieldError>{thresholdError}</FieldError>
            </Field>
          )}
          {!isOff && (
            <Field>
              <FieldLabel htmlFor="run-idle-after">Show as idle after stopped for (minutes)</FieldLabel>
              <Input
                id="run-idle-after"
                type="number"
                min={1}
                max={1440}
                value={idleAfter}
                disabled={isPending}
                aria-invalid={Boolean(idleAfterError)}
                onChange={(event) => setIdleAfter(event.target.value)}
              />
              <FieldError>{idleAfterError}</FieldError>
            </Field>
          )}
          {!isOff && (
            <Field>
              <FieldLabel htmlFor="run-off-after">Show as off after no data for (minutes)</FieldLabel>
              <Input
                id="run-off-after"
                type="number"
                min={1}
                max={1440}
                value={offAfter}
                disabled={isPending}
                aria-invalid={Boolean(offAfterError)}
                onChange={(event) => setOffAfter(event.target.value)}
              />
              <FieldError>{offAfterError}</FieldError>
            </Field>
          )}
          {!isOff && outputs.length > 0 && (
            <Field>
              <FieldLabel htmlFor="run-output">Count what it makes in</FieldLabel>
              <Select value={output} disabled={isPending} onValueChange={setOutput}>
                <SelectTrigger id="run-output" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>
                    {rule === 'changes' && !isSwitch ? 'The reading itself' : "Don't count"}
                  </SelectItem>
                  {outputs.map((item) => (
                    <SelectItem key={item.key} value={item.key}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          {!isOff && stopFields.fields.length > 0 && (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">When it stops, ask for</legend>
              {stopFields.fields.map(({ definition, ticked }) => (
                <CheckboxField
                  key={definition.id}
                  id={`run-stop-${definition.key}`}
                  checked={ticked}
                  onCheckedChange={(checked) => stopFields.setTicked(definition.id, checked)}
                  disabled={isPending}
                >
                  {definition.label}
                </CheckboxField>
              ))}
            </fieldset>
          )}
          <FieldError>{error ? getErrorMessage(error) : undefined}</FieldError>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isPending}
              loadingText="Saving…"
              disabled={!isOff && stopFields.isPending}
            >
              Save running rule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
