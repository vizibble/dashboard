import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { AddInputButton } from '@/app/pages/devices/detail/components/add-input-button';
import { DeviceKeyPanel } from '@/app/pages/devices/shared/components/device-key-panel';
import { useRotateDeviceKey } from '@/app/pages/devices/shared/hooks/use-device-mutations';
import type { DeviceDetail, DeviceInput } from '@/app/pages/devices/shared/types';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { DataTable, type DataTableColumn } from '@/app/shared/components/table/data-table';
import { Button } from '@/app/shared/components/ui/button';
import { Dialog, DialogContent } from '@/app/shared/components/ui/dialog';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';
import { formatRelative } from '@/app/shared/utils/time/format-date';

function inputValue(input: DeviceInput) {
  return String(input.value_numeric ?? input.value_text ?? input.value_boolean ?? '');
}

const inputColumns = (templateId: string): DataTableColumn<DeviceInput>[] => [
  {
    id: 'input',
    header: 'Input',
    cell: (input) => <span className="font-mono text-xs break-all">{input.name}</span>,
  },
  { id: 'value', header: 'Last value', className: 'tabular-nums', cell: inputValue },
  {
    id: 'status',
    header: 'Status',
    cell: (input) =>
      input.problem ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-amber-700 dark:text-amber-400">Ignored: {input.problem}</span>
          <AddInputButton input={input} templateId={templateId} />
        </div>
      ) : (
        <span className="text-muted-foreground">Saved {formatRelative(input.at)}</span>
      ),
  },
];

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
    <FormView>
      <FormSection
        title="Connection"
        description={device.last_seen_at ? `Data ${formatRelative(device.last_seen_at)}` : 'Waiting for data'}
        columns={1}
        actions={
          can({ device: ['update'] }) && (
            <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
              <ArrowsClockwiseIcon /> New key
            </Button>
          )
        }
      >
        {device.inputs.length > 0 && (
          <div className="overflow-hidden">
            <DataTable
              columns={inputColumns(device.template_id)}
              rows={device.inputs}
              getRowId={(input) => input.name}
            />
          </div>
        )}
      </FormSection>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => void rotateKey()}
        title={`Replace the key for ${device.name}?`}
        description="The device stops sending data until you enter the new key in its settings."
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
    </FormView>
  );
}
