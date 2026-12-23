import { CheckIcon, CopyIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import { useState, type ReactNode } from 'react';

import { ChatGptLogo, ClaudeLogo, GeminiLogo } from '@/app/pages/settings/account/components/icons';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { toast } from '@/app/shared/hooks/use-toast';

export type AiProvider = {
  name: string;
  /** Found in the names of this assistant's connected apps. */
  keyword: string;
  logo: typeof ChatGptLogo;
  /** What to do in the assistant, in order. The link to paste is shown under the last step. */
  steps: { id: string; text: ReactNode }[];
  /** Claude's computer app is set up with a file instead of the link. */
  hasSetupFile?: boolean;
};

export const AI_PROVIDERS: AiProvider[] = [
  {
    name: 'ChatGPT',
    keyword: 'chatgpt',
    logo: ChatGptLogo,
    steps: [
      { id: 'open', text: 'Open ChatGPT on your computer or phone.' },
      {
        id: 'settings',
        text: (
          <>
            Go to <b>Settings</b>, <b>Connected Apps</b>, <b>Add New</b>.
          </>
        ),
      },
      {
        id: 'paste',
        text: (
          <>
            Paste this link and choose <b>Save</b>.
          </>
        ),
      },
    ],
  },
  {
    name: 'Claude',
    keyword: 'claude',
    logo: ClaudeLogo,
    steps: [
      {
        id: 'settings',
        text: (
          <>
            Open claude.ai and go to <b>Settings</b>, <b>Connectors</b>.
          </>
        ),
      },
      {
        id: 'paste',
        text: (
          <>
            Choose <b>Add Connector</b> and paste this link.
          </>
        ),
      },
    ],
    hasSetupFile: true,
  },
  {
    name: 'Google Gemini',
    keyword: 'gemini',
    logo: GeminiLogo,
    steps: [
      { id: 'open', text: 'Open Gemini in your browser or phone app.' },
      {
        id: 'settings',
        text: (
          <>
            Go to <b>Settings</b>, <b>Extensions / Tools</b>.
          </>
        ),
      },
      { id: 'paste', text: 'Add a new tool and paste this link.' },
    ],
  },
];

function downloadClaudeConfig(mcpUrl: string) {
  const config = { mcpServers: { vizibble: { url: mcpUrl } } };

  const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }));

  const link = document.createElement('a');

  link.href = url;
  link.download = 'claude_desktop_config.json';
  link.click();
  URL.revokeObjectURL(url);
}

type ConnectDialogProps = {
  provider: AiProvider | null;
  mcpUrl: string;
  onClose: () => void;
};

/** How to add Vizibble to one assistant. */
export function ConnectDialog({ provider, mcpUrl, onClose }: ConnectDialogProps) {
  if (!provider) {
    return null;
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <provider.logo /> Connect {provider.name}
          </DialogTitle>
        </DialogHeader>

        <ol className="list-decimal space-y-2 pl-5 text-sm">
          {provider.steps.map((step) => (
            <li key={step.id}>{step.text}</li>
          ))}
        </ol>
        <CopyLink url={mcpUrl} />

        {provider.hasSetupFile && (
          <div className="space-y-3 border-t pt-4 text-sm">
            <p>
              Using the Claude computer app? Download the setup file and add it in the app under{' '}
              <b>Settings</b>, <b>Developer</b>.
            </p>
            <Button size="sm" variant="outline" onClick={() => downloadClaudeConfig(mcpUrl)}>
              <DownloadSimpleIcon aria-hidden="true" /> Download setup file
            </Button>
          </div>
        )}

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ variant: 'destructive', title: "Couldn't copy. Press and hold the link to copy it." });
    }
  };

  return (
    <div className="bg-muted flex items-center gap-3 rounded-lg py-2 pr-2 pl-4">
      <span className="min-w-0 flex-1 text-sm break-all select-all">{url}</span>
      <Button size="sm" className="shrink-0" onClick={() => void copy()}>
        {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
        {copied ? 'Copied' : 'Copy link'}
      </Button>
    </div>
  );
}
