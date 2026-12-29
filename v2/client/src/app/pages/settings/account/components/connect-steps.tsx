import { CheckCircleIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

import { Spinner } from '@/app/shared/components/ui/spinner';

const EXAMPLES = [
  'Which devices are offline right now?',
  'Compare today with yesterday.',
  'Make a dashboard for my main readings.',
];

type StepProps = { number: number; title: string; children?: ReactNode };

/** One numbered step of connecting an assistant or a phone. */
export function Step({ number, title, children }: StepProps) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden="true"
        className="bg-muted flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums"
      >
        {number}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="leading-6 font-medium">{title}</h3>
        {children}
      </div>
    </li>
  );
}

type ConnectStatusProps = { state: 'idle' | 'waiting' | 'connected' };

/** Says that the page is watching for the connection, then that it worked and what to ask first. */
export function ConnectStatus({ state }: ConnectStatusProps) {
  return (
    <>
      <div role="status" className="text-sm empty:hidden">
        {state === 'connected' && (
          <p className="text-status-healthy-fg flex items-center gap-2 font-medium">
            <CheckCircleIcon weight="fill" className="size-5" aria-hidden="true" /> Ready to use
          </p>
        )}
        {state === 'waiting' && (
          <p className="text-muted-foreground flex items-center gap-2">
            <Spinner className="size-4 shrink-0" aria-hidden="true" /> Waiting for you to finish. This updates
            by itself.
          </p>
        )}
      </div>
      {state === 'connected' && (
        <div className="space-y-2 text-sm">
          <p className="font-medium">Try asking</p>
          <ul className="space-y-2">
            {EXAMPLES.map((example) => (
              <li key={example} className="bg-muted rounded-lg px-4 py-2">
                {example}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
