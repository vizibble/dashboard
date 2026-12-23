import { CheckIcon, CopyIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import { ChatGptLogo, ClaudeLogo, GeminiLogo } from '@/app/pages/integrations/shared/components/icons';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { toast } from '@/app/shared/hooks/use-toast';

export type ConnectProvider = 'chatgpt' | 'claude' | 'gemini';

type ConnectDialogProps = {
  provider: ConnectProvider | null;
  mcpUrl: string;
  onClose: () => void;
};

export function ConnectDialog({ provider, mcpUrl, onClose }: ConnectDialogProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast({ variant: 'destructive', title: "Couldn't copy. Press and hold the link to copy it." });

      return;
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const downloadClaudeConfig = () => {
    const config = {
      mcpServers: {
        vizibble: {
          url: mcpUrl,
        },
      },
    };

    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });

    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');

    a.href = url;
    a.download = 'claude_desktop_config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!provider) {
    return null;
  }

  const providerNames: Record<ConnectProvider, string> = {
    chatgpt: 'ChatGPT',
    claude: 'Claude',
    gemini: 'Google Gemini',
  };

  const providerName = providerNames[provider];

  return (
    <Dialog open={provider !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[calc(100vw-2rem)] overflow-x-hidden sm:max-w-md">
        <DialogHeader className="gap-1.5">
          <div className="flex items-center gap-2.5">
            {provider === 'chatgpt' && <ChatGptLogo className="size-6" />}
            {provider === 'claude' && <ClaudeLogo className="size-6" />}
            {provider === 'gemini' && <GeminiLogo className="size-6" />}
            <DialogTitle className="text-base">Connect to {providerName}</DialogTitle>
          </div>
          <DialogDescription className="text-xs">
            Follow these simple steps to link your factory with {providerName}.
          </DialogDescription>
        </DialogHeader>

        {/* ChatGPT Flow */}
        {provider === 'chatgpt' && (
          <div className="space-y-4 pt-2">
            <div className="bg-muted/30 space-y-3 rounded-lg border p-4 text-xs">
              <span className="text-foreground block text-sm font-semibold">How to connect:</span>

              <div className="text-muted-foreground space-y-2 leading-relaxed">
                <div className="flex items-start gap-2">
                  <span className="bg-primary/10 text-primary flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                    1
                  </span>
                  <span>
                    Open <b>ChatGPT</b> on your computer or phone.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="bg-primary/10 text-primary flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                    2
                  </span>
                  <span>
                    Go to <b>Settings &rarr; Connected Apps &rarr; Add New</b>.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="bg-primary/10 text-primary flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                    3
                  </span>
                  <span>
                    Paste your factory link below and tap <b>Save</b>:
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <code className="bg-background min-w-0 flex-1 rounded border px-2.5 py-1.5 font-mono text-xs break-all">
                  {mcpUrl}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 gap-1 text-xs"
                  onClick={() => void copyText(mcpUrl, 'chatgpt-url')}
                >
                  {copiedKey === 'chatgpt-url' ? (
                    <CheckIcon className="size-3.5 text-emerald-600" />
                  ) : (
                    <CopyIcon className="size-3.5" />
                  )}
                  {copiedKey === 'chatgpt-url' ? 'Copied' : 'Copy Link'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Claude Flow */}
        {provider === 'claude' && (
          <div className="space-y-4 pt-2">
            {/* Claude Web */}
            <div className="bg-muted/30 space-y-3 rounded-lg border p-4 text-xs">
              <span className="text-foreground block text-sm font-semibold">
                For Claude Website (claude.ai):
              </span>
              <div className="text-muted-foreground space-y-2 leading-relaxed">
                <div className="flex items-start gap-2">
                  <span className="bg-primary/10 text-primary flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                    1
                  </span>
                  <span>
                    Open <b>claude.ai</b> and go to <b>Settings &rarr; Connectors</b>.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="bg-primary/10 text-primary flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                    2
                  </span>
                  <span>
                    Click <b>Add Connector</b> and paste this link:
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <code className="bg-background min-w-0 flex-1 rounded border px-2.5 py-1.5 font-mono text-xs break-all">
                  {mcpUrl}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 gap-1 text-xs"
                  onClick={() => void copyText(mcpUrl, 'claude-url')}
                >
                  {copiedKey === 'claude-url' ? (
                    <CheckIcon className="size-3.5 text-emerald-600" />
                  ) : (
                    <CopyIcon className="size-3.5" />
                  )}
                  {copiedKey === 'claude-url' ? 'Copied' : 'Copy Link'}
                </Button>
              </div>
            </div>

            {/* Claude Computer App */}
            <div className="bg-muted/30 space-y-2 rounded-lg border p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-foreground text-sm font-semibold">For Claude Computer App:</span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 text-xs"
                  onClick={downloadClaudeConfig}
                >
                  <DownloadSimpleIcon className="size-3" />
                  Download Setup File
                </Button>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Click <b>Download Setup File</b> above, open Claude App Settings, and paste it under Developer
                Settings.
              </p>
            </div>
          </div>
        )}

        {/* Gemini Flow */}
        {provider === 'gemini' && (
          <div className="space-y-4 pt-2">
            <div className="bg-muted/30 space-y-3 rounded-lg border p-4 text-xs">
              <span className="text-foreground block text-sm font-semibold">How to connect:</span>

              <div className="text-muted-foreground space-y-2 leading-relaxed">
                <div className="flex items-start gap-2">
                  <span className="bg-primary/10 text-primary flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                    1
                  </span>
                  <span>
                    Open <b>Google Gemini</b> in your browser or phone app.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="bg-primary/10 text-primary flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                    2
                  </span>
                  <span>
                    Go to <b>Settings &rarr; Extensions / Tools</b>.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="bg-primary/10 text-primary flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                    3
                  </span>
                  <span>Add a new tool and paste your factory link below:</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <code className="bg-background min-w-0 flex-1 rounded border px-2.5 py-1.5 font-mono text-xs break-all">
                  {mcpUrl}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 gap-1 text-xs"
                  onClick={() => void copyText(mcpUrl, 'gemini-url')}
                >
                  {copiedKey === 'gemini-url' ? (
                    <CheckIcon className="size-3.5 text-emerald-600" />
                  ) : (
                    <CopyIcon className="size-3.5" />
                  )}
                  {copiedKey === 'gemini-url' ? 'Copied' : 'Copy Link'}
                </Button>
              </div>
            </div>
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
