import { z } from 'zod';

import { SUPPORT_EMAIL } from './legal';

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .pipe(z.email({ error: 'Enter a valid email address' }))
    .transform((value) => value.toLowerCase()),
  password: z.string().min(1, 'Password is required').max(1024, 'Password is too long'),
});

export type LoginInput = z.infer<typeof loginSchema>;

/** Error code when the account to delete is the only owner of an organisation. */
export const SOLE_OWNER = 'SOLE_OWNER';

/** What to tell someone whose account could not be deleted, from the error code the server sent. */
export function deleteAccountMessage(code: string | undefined) {
  switch (code) {
    case SOLE_OWNER:
      return `You are the only owner of an organisation. Make another member an owner in the web app first, or email ${SUPPORT_EMAIL} to close the organisation.`;
    case 'INVALID_PASSWORD':
      return 'That password is not correct.';
    case 'SESSION_EXPIRED':
      return 'For your security, sign out, log in again, then delete your account.';
    default:
      return "Couldn't delete your account. Try again.";
  }
}
