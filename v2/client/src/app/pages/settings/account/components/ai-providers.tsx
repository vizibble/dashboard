import type { ReactNode } from 'react';

import {
  AiAssistantLogo,
  ChatGptLogo,
  ClaudeLogo,
  GeminiLogo,
} from '@/app/pages/settings/account/components/icons';

export type AiProvider = {
  name: string;
  /** Found in the names of this assistant's connected apps. */
  keyword?: string;
  logo: typeof ChatGptLogo;
  /** The assistant's own page for adding a link. */
  url?: string;
  /** What to do there with the copied link. */
  add: ReactNode;
  /** Who can't do this alone, said before they try. */
  note?: string;
};

// Menu names follow each assistant's own help pages (checked December 2026).
export const AI_PROVIDERS: AiProvider[] = [
  {
    name: 'ChatGPT',
    keyword: 'chatgpt',
    logo: ChatGptLogo,
    url: 'https://chatgpt.com/plugins',
    add: (
      <>
        Choose <b>+</b>, then <b>Add custom MCP server</b>. Name it Vizibble, paste the link, choose{' '}
        <b>OAuth</b> and create it.
      </>
    ),
    note: 'Use a browser on a computer. On a work account, your admin may need to add it.',
  },
  {
    name: 'Claude',
    keyword: 'claude',
    logo: ClaudeLogo,
    url: 'https://claude.ai/customize/connectors',
    add: (
      <>
        Choose <b>+ Add</b>, then <b>Add custom connector</b>. Paste the link, then <b>Continue</b> and{' '}
        <b>Add</b>.
      </>
    ),
    note: 'On a Team or Enterprise plan, an owner adds it first.',
  },
  {
    name: 'Google Gemini',
    keyword: 'gemini',
    logo: GeminiLogo,
    url: 'https://gemini.google.com',
    add: (
      <>
        Go to <b>Settings</b>, <b>Connected Apps</b>, <b>Add a custom app</b>. Paste the link and choose{' '}
        <b>Next</b>.
      </>
    ),
    note: 'Only for personal Google accounts in the US for now.',
  },
];

export const OTHER_APP: AiProvider = {
  name: 'Another app',
  logo: AiAssistantLogo,
  add: 'In your app, add a remote MCP server and paste the link.',
};

/** The assistant an app belongs to, by name: "Claude" and "Claude Desktop" are both Claude. */
export function providerOf(appName: string) {
  const name = appName.toLowerCase();

  return AI_PROVIDERS.find((item) => item.keyword && name.includes(item.keyword));
}
