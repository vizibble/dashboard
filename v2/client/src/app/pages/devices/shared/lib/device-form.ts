import { z } from 'zod';

export const deviceFormSchema = z.object({
  template_id: z.string().min(1, 'Choose a template.'),
  name: z.string().min(1, 'Enter the machine name.').max(160),
  location_id: z.string().min(1, 'Choose a location.'),
});

export type DeviceFormValues = z.infer<typeof deviceFormSchema>;

export const emptyDeviceForm: DeviceFormValues = { template_id: '', name: '', location_id: '' };
