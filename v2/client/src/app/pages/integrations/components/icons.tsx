import type { ComponentProps } from 'react';

import { cn } from '@/app/shared/utils/cn';

/** Renders the AI assistant and MCP logo. */
export function AiAssistantLogo({ className, ...props }: ComponentProps<'svg'>) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('size-8', className)}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M16 6C12.13 6 9 9.13 9 13c0 2.39 1.19 4.5 3 5.78V22a2 2 0 002 2h4a2 2 0 002-2v-3.22c1.81-1.28 3-3.39 3-5.78 0-3.87-3.13-7-7-7z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M13 24h6M14 26h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="6" cy="10" r="1.2" fill="currentColor" opacity="0.6" />
      <circle cx="26" cy="10" r="1.2" fill="currentColor" opacity="0.6" />
      <circle cx="8" cy="6" r="0.8" fill="currentColor" opacity="0.4" />
      <circle cx="24" cy="6" r="0.8" fill="currentColor" opacity="0.4" />
    </svg>
  );
}

/** WhatsApp brand logo. */
export function WhatsAppLogo({ className, ...props }: ComponentProps<'svg'>) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('size-8', className)}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M16 4C9.37 4 4 9.37 4 16c0 2.12.56 4.12 1.54 5.86L4 28l6.34-1.49A11.93 11.93 0 0016 28c6.63 0 12-5.37 12-12S22.63 4 16 4z"
        fill="#25D366"
      />
      <path
        d="M22.36 19.14c-.35-.17-2.05-1.01-2.37-1.13-.32-.11-.55-.17-.79.17-.23.35-.9 1.13-1.1 1.36-.2.23-.41.26-.76.09-.35-.18-1.47-.54-2.8-1.73-1.03-.92-1.73-2.06-1.93-2.41-.2-.35-.02-.54.15-.71.16-.16.35-.41.53-.62.17-.2.23-.35.35-.58.12-.23.06-.44-.03-.62-.09-.17-.79-1.9-1.08-2.6-.28-.69-.58-.59-.79-.6h-.67c-.23 0-.6.09-.92.44-.32.35-1.21 1.18-1.21 2.88s1.24 3.34 1.41 3.57c.18.23 2.44 3.73 5.92 5.23.83.36 1.47.57 1.98.73.83.26 1.59.23 2.19.14.67-.1 2.05-.84 2.34-1.65.29-.81.29-1.5.2-1.65-.09-.14-.32-.23-.67-.4z"
        fill="white"
      />
    </svg>
  );
}

/** MCP protocol icon — a small plug/connector. */
export function McpIcon({ className, ...props }: ComponentProps<'svg'>) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('size-4', className)}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M7 3v3M13 3v3M5 6h10a1 1 0 011 1v3a5 5 0 01-5 5h0a5 5 0 01-5-5V7a1 1 0 011-1zM10 15v2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
