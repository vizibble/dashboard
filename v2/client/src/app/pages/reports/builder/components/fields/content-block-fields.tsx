import { blockAlignments } from '@vizibble/shared/reports';

import { RichTextEditor } from '@/app/pages/reports/builder/components/fields/rich-text-editor';
import type { ReportBlock } from '@/app/pages/reports/shared/types';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { isOneOf } from '@/app/shared/utils/is-one-of';

type BlockOf<T extends ReportBlock['type']> = Extract<ReportBlock, { type: T }>;

type FieldsProps<T extends ReportBlock['type']> = {
  block: BlockOf<T>;
  onChange: (block: BlockOf<T>) => void;
};

const ALIGN_LABELS = { left: 'Left', center: 'Centre', right: 'Right' } as const;

function AlignField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: (typeof blockAlignments)[number];
  onChange: (value: (typeof blockAlignments)[number]) => void;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>Alignment</FieldLabel>
      <Select value={value} onValueChange={(next) => isOneOf(blockAlignments, next) && onChange(next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {blockAlignments.map((align) => (
            <SelectItem key={align} value={align}>
              {ALIGN_LABELS[align]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

const LEVELS = [
  { value: '1', label: 'Large' },
  { value: '2', label: 'Medium' },
  { value: '3', label: 'Small' },
] as const;

export function HeadingFields({ block, onChange }: FieldsProps<'heading'>) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor="heading-text">Text</FieldLabel>
        <Input
          id="heading-text"
          value={block.text}
          maxLength={200}
          onChange={(event) => onChange({ ...block, text: event.target.value })}
        />
      </Field>
      <div className="flex flex-col gap-4">
        <Field>
          <FieldLabel htmlFor="heading-level">Size</FieldLabel>
          <Select
            value={String(block.level)}
            onValueChange={(value) => onChange({ ...block, level: Number(value) })}
          >
            <SelectTrigger id="heading-level" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEVELS.map((level) => (
                <SelectItem key={level.value} value={level.value}>
                  {level.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <AlignField
          id="heading-align"
          value={block.align}
          onChange={(align) => onChange({ ...block, align })}
        />
      </div>
    </>
  );
}

export function TextFields({ block, onChange }: FieldsProps<'text'>) {
  return (
    <Field>
      <FieldLabel id="text-label" htmlFor="text-body">
        Text
      </FieldLabel>
      <RichTextEditor
        id="text-body"
        aria-labelledby="text-label"
        value={block.html}
        onChange={(html) => onChange({ ...block, html })}
      />
    </Field>
  );
}

export function ButtonFields({ block, onChange }: FieldsProps<'button'>) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor="button-text">Label</FieldLabel>
        <Input
          id="button-text"
          value={block.text}
          maxLength={60}
          onChange={(event) => onChange({ ...block, text: event.target.value })}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="button-url" required>
          Link
        </FieldLabel>
        <Input
          id="button-url"
          type="url"
          inputMode="url"
          placeholder="https://"
          value={block.link_url}
          onChange={(event) => onChange({ ...block, link_url: event.target.value.trim() })}
        />
      </Field>
      <AlignField id="button-align" value={block.align} onChange={(align) => onChange({ ...block, align })} />
    </>
  );
}

export function SpacerFields({ block, onChange }: FieldsProps<'spacer'>) {
  return (
    <Field>
      <FieldLabel htmlFor="spacer-height">Height (px)</FieldLabel>
      <Input
        id="spacer-height"
        type="number"
        inputMode="numeric"
        min={8}
        max={120}
        step={4}
        value={block.height}
        onChange={(event) => onChange({ ...block, height: Number(event.target.value) || 24 })}
      />
    </Field>
  );
}
