import { z } from 'zod';

export const templateDetailsSchema = z.object({
  name: z.string().min(1, 'Give the template a name.').max(160),
  description: z.string().max(2000).optional(),
});

export type TemplateDetailsValues = z.infer<typeof templateDetailsSchema>;

export const emptyTemplateDetails: TemplateDetailsValues = { name: '', description: '' };

export function toTemplateDetails(values: TemplateDetailsValues) {
  return {
    name: values.name.trim(),
    description: values.description?.trim() || null,
  };
}
