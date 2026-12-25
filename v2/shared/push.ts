import { z } from 'zod';

export const pushTokenSchema = z
  .object({ token: z.string().regex(/^Expo(nent)?PushToken\[[^\]]+\]$/) })
  .strict();
