import { z } from 'zod';

export const uploadedImageSchema = z.object({
  url: z.url(),
  email_url: z.url(),
});

export type UploadedImage = z.infer<typeof uploadedImageSchema>;
