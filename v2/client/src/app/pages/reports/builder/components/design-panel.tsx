import type { ReportBuilder } from '@/app/pages/reports/builder/hooks/use-report-builder';
import { ColorPicker } from '@/app/shared/components/ui/color-picker';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { Textarea } from '@/app/shared/components/ui/textarea';

const ACCENT_SWATCHES = [
  '#3fafd5',
  '#176580',
  '#0f8a8f',
  '#2f6fdf',
  '#6b4fd1',
  '#c2410c',
  '#b42318',
  '#1e7a3c',
];

type DesignPanelProps = Pick<ReportBuilder, 'draft' | 'dispatch'>;

/** Branding shared by every block: accent colour, header and footer text. */
export function DesignPanel({ draft, dispatch }: DesignPanelProps) {
  const patch = (values: Partial<typeof draft>) => dispatch({ type: 'patch', patch: values });

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="brand-color">Accent colour</FieldLabel>
        <ColorPicker
          id="brand-color"
          value={draft.brand_color}
          swatches={ACCENT_SWATCHES}
          onChange={(brand_color) => patch({ brand_color })}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="footer-text">Footer note</FieldLabel>
        <Textarea
          id="footer-text"
          rows={3}
          maxLength={500}
          placeholder="Questions about this report? Contact the plant manager."
          value={draft.footer_text ?? ''}
          onChange={(event) => patch({ footer_text: event.target.value || null })}
        />
      </Field>
    </div>
  );
}
