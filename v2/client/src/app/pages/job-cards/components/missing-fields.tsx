import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { SetUpFirst } from '@/app/pages/(organisation)/shared/components/set-up-first';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { TemplateParametersDialog } from '@/app/pages/templates/shared/components/template-parameters-dialog';

/** Shown on a job, stop or reject form when the device's template asks for nothing on it. */
export function MissingFields({ deviceId }: { deviceId: string }) {
  const { organisation } = useOrganisationContext();

  const { data: devices = [] } = useFetchDevices(organisation.id);

  const templateId = devices.find((device) => device.id === deviceId)?.template_id;

  const [choosing, setChoosing] = useState(false);

  return (
    <>
      <SetUpFirst missing="Nothing to fill in here yet." permission={{ template: ['update'] }}>
        <button type="button" onClick={() => setChoosing(true)}>
          Choose what to ask
        </button>
      </SetUpFirst>
      {choosing && <TemplateParametersDialog templateId={templateId} onClose={() => setChoosing(false)} />}
    </>
  );
}
