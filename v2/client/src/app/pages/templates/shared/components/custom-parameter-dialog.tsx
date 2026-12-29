import { DetailRulesFields } from '@/app/pages/templates/shared/components/detail-rules-fields';
import { useCustomParameterForm } from '@/app/pages/templates/shared/hooks/use-custom-parameter-form';
import { DATA_TYPE_LABELS, DATA_TYPES } from '@/app/pages/templates/shared/lib/parameters';
import type { MetricDataType, TemplateParameterInput } from '@/app/pages/templates/shared/types';
import { CheckboxField } from '@/app/shared/components/builder/checkbox-field';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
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
import { isOneOf } from '@/app/shared/utils/is-one-of';

const KINDS = ['reading', 'context', 'calculated'] as const;

/** A formula only yields numbers; the team only fills in text or numbers. */
function allowsType(kind: (typeof KINDS)[number], type: string) {
  if (kind === 'calculated') {
    return type === 'number' || type === 'integer';
  }
  if (kind === 'context') {
    return type === 'string' || type === 'number';
  }

  return true;
}

type CustomParameterDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialLabel: string;
  /** The name a device already sends it under; otherwise it is made from the label. */
  deviceKey?: string;
  initialType?: MetricDataType;
  takenKeys: Set<string>;
  onCreated: (parameter: TemplateParameterInput) => void;
};

export function CustomParameterDialog({
  open,
  onOpenChange,
  initialLabel,
  deviceKey,
  initialType,
  takenKeys,
  onCreated,
}: CustomParameterDialogProps) {
  const {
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
  } = useCustomParameterForm({
    initialLabel,
    deviceKey,
    initialType,
    takenKeys,
    onCreated: (parameter) => {
      onCreated(parameter);
      onOpenChange(false);
    },
  });

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isPending) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a new field</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-4">
            <Field>
              <FieldLabel htmlFor="custom-parameter-label" required>
                Name
              </FieldLabel>
              <Input
                id="custom-parameter-label"
                // eslint-disable-next-line jsx-a11y/no-autofocus -- the dialog opens for this one field.
                autoFocus
                value={label}
                placeholder="e.g. Temperature"
                disabled={isPending}
                onChange={(event) => setLabel(event.target.value)}
              />
            </Field>

            {kind === 'calculated' && (
              <Field>
                <FieldLabel htmlFor="custom-parameter-formula" required>
                  Formula
                </FieldLabel>
                <Input
                  id="custom-parameter-formula"
                  value={formula}
                  placeholder="e.g. temperature * 1.8 + 32"
                  disabled={isPending}
                  onChange={(event) => setFormula(event.target.value)}
                />
              </Field>
            )}

            <Field>
              <FieldLabel htmlFor="custom-parameter-kind" required>
                Where does it come from?
              </FieldLabel>
              <Select
                value={kind}
                onValueChange={(next) => isOneOf(KINDS, next) && setKind(next)}
                disabled={isPending}
              >
                <SelectTrigger id="custom-parameter-kind" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="reading">Sent by the device</SelectItem>
                  <SelectItem value="context">Filled in by your team</SelectItem>
                  <SelectItem value="calculated">Calculated from a formula</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="custom-parameter-type" required>
                Type
              </FieldLabel>
              <Select value={dataType} onValueChange={setDataType} disabled={isPending}>
                <SelectTrigger id="custom-parameter-type" className="w-full">
                  <SelectValue placeholder="Choose a type" />
                </SelectTrigger>
                <SelectContent>
                  {DATA_TYPES.filter((type) => allowsType(kind, type)).map((type) => (
                    <SelectItem key={type} value={type}>
                      {DATA_TYPE_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          {kind === 'reading' && (dataType === 'number' || dataType === 'integer') && (
            <div className="space-y-4">
              <Field>
                <FieldLabel htmlFor="custom-parameter-unit">Unit</FieldLabel>
                <Input
                  id="custom-parameter-unit"
                  value={unit}
                  placeholder="e.g. Celsius"
                  maxLength={40}
                  disabled={isPending}
                  onChange={(event) => setUnit(event.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="custom-parameter-symbol">Unit symbol</FieldLabel>
                <Input
                  id="custom-parameter-symbol"
                  value={symbol}
                  placeholder="e.g. °C"
                  maxLength={40}
                  disabled={isPending}
                  onChange={(event) => setSymbol(event.target.value)}
                />
              </Field>
            </div>
          )}

          {kind === 'reading' && (dataType === 'number' || dataType === 'integer') && (
            <CheckboxField
              id="parameter-counter"
              checked={isCounter}
              onCheckedChange={setCounter}
              disabled={isPending}
            >
              Keeps adding up, like an energy meter or piece counter
            </CheckboxField>
          )}

          {kind === 'context' && (
            <DetailRulesFields
              dataType={dataType}
              rules={rules}
              onChange={setRules}
              catalogue={catalogue}
              disabled={isPending}
            />
          )}

          <FieldError>{error}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isPending} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending} loading={isPending} loadingText="Adding…">
              Add field
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
