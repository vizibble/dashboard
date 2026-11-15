import { CheckIcon, CopyIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import { Button } from '@/app/shared/components/ui/button';
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';

/** Dialog body that shows a freshly issued device key exactly once. */
export function DeviceKeyPanel({ deviceKey, onDone }: { deviceKey: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(deviceKey);
      setCopied(true);
    } catch {
      // Clipboard can be blocked; the key stays selectable.
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Copy the device key</DialogTitle>
        <DialogDescription>
          The device uses this key to send its readings. It won&apos;t be shown again, so copy it now and keep
          it somewhere safe.
        </DialogDescription>
      </DialogHeader>
      <div className="bg-muted overflow-x-auto rounded-md p-3 font-mono text-sm break-all select-all">
        {deviceKey}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={() => void copy()}>
          {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy key'}
        </Button>
        <Button onClick={onDone}>Done</Button>
      </DialogFooter>
    </>
  );
}
