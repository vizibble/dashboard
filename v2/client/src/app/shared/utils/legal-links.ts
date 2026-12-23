// The policies live on the website (one copy, on the domain they cover). Open them in a new tab so a half-filled sign-up form is not lost.
const SITE = 'https://vizibble.in';

export const LEGAL_URLS = {
  privacy: `${SITE}/privacy`,
  terms: `${SITE}/terms`,
  cookies: `${SITE}/cookies`,
} as const;
