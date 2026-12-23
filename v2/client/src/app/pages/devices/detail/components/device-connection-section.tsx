import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { DeviceKeyPanel } from '@/app/pages/devices/shared/components/device-key-panel';
import { useRotateDeviceKey } from '@/app/pages/devices/shared/hooks/use-device-mutations';
import type { DeviceDetail, DeviceInput } from '@/app/pages/devices/shared/types';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { Button } from '@/app/shared/components/ui/button';
import { Dialog, DialogContent } from '@/app/shared/components/ui/dialog';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';
import { formatRelative } from '@/app/shared/utils/time/format-date';

function inputValue(input: DeviceInput) {
  return String(input.value_numeric ?? input.value_text ?? input.value_boolean ?? '');
}

/** What the device's hardware sends, and its key. */
export function DeviceConnectionSection({ device }: { device: DeviceDetail }) {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const { mutateAsync: rotate, isPending } = useRotateDeviceKey(organisation.id);

  const [newKey, setNewKey] = useState<string | null>(null);

  const [confirming, setConfirming] = useState(false);

  const rotateKey = async () => {
    try {
      setNewKey((await rotate(device.id)).device_key);
      setConfirming(false);
    } catch (cause: unknown) {
      toast({ variant: 'destructive', title: getErrorMessage(cause, "Couldn't make a new key.") });
    }
  };

  return (
    <section className="surface space-y-3 p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-medium">Connection</h2>
          <p className="text-muted-foreground text-sm">
            {device.last_seen_at ? `Data ${formatRelative(device.last_seen_at)}` : 'Waiting for data'}
          </p>
        </div>
        {can({ device: ['update'] }) && (
          <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
            <ArrowsClockwiseIcon /> New key
          </Button>
        )}
      </div>
      {device.inputs.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-left">
              <tr>
                <th className="py-1 font-normal">Input</th>
                <th className="py-1 font-normal">Last value</th>
                <th className="py-1 font-normal">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {device.inputs.map((input) => (
                <tr key={input.name}>
                  <td className="py-2 pr-4 font-mono break-all">{input.name}</td>
                  <td className="py-2">{inputValue(input)}</td>
                  <td className="py-2">
                    {input.problem ? (
                      <span className="text-amber-700 dark:text-amber-400">Ignored: {input.problem}</span>
                    ) : (
                      <span className="text-muted-foreground">Saved {formatRelative(input.at)}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => void rotateKey()}
        title={`Replace the key for ${device.name}?`}
        description="The machine stops sending data until you enter the new key in its settings."
        confirmLabel="Replace key"
        destructive
        isPending={isPending}
      />
      {/* Shown once, so only its button closes it. */}
      <Dialog open={newKey !== null}>
        <DialogContent showClose={false} onEscapeKeyDown={(event) => event.preventDefault()}>
          {newKey && <DeviceKeyPanel deviceKey={newKey} onDone={() => setNewKey(null)} />}
        </DialogContent>
      </Dialog>
    </section>
  );
}
