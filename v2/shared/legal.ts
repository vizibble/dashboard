// The policies live on the website (one copy, on the domain they cover).
const SITE = 'https://vizibble.in';

export const LEGAL_URLS = {
  privacy: `${SITE}/privacy`,
  terms: `${SITE}/terms`,
  cookies: `${SITE}/cookies`,
} as const;

export const SUPPORT_EMAIL = 'contact@vizibble.in';
