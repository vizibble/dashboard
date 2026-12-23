import { useQueries } from '@tanstack/react-query';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { activityQueries } from '@/app/pages/activity/shared/queries';
import type { AnalyticsResult } from '@/app/pages/dashboards/shared/types';

/** Running / idle / off and OEE of each device in the widget, over the widget's period, from its template's running rule. */
export function useWidgetActivities(result: AnalyticsResult) {
  const { organisation } = useOrganisationContext();

  const devices = result.values.flatMap((value) =>
    value.device_id ? [{ id: value.device_id, name: value.device_name ?? '' }] : [],
  );

  const period = {
    timeRange: 'custom' as const,
    timeFrom: result.range.from.toISOString(),
    timeTo: result.range.to.toISOString(),
  };

  const queries = useQueries({
    queries: devices.map((device) => activityQueries.activity(organisation.id, device.id, period)),
  });

  const rows = devices.flatMap((device, index) => {
    const activity = queries[index]?.data;

    return activity ? [{ device, activity }] : [];
  });

  const isPending = queries.some((query) => query.isPending);

  // A live range moves on every refresh, which is a new query. Keep showing the last answer
  // meanwhile, so the widget doesn't blank and an open stop form isn't lost.
  const version = queries.map((query) => query.dataUpdatedAt).join();

  const [kept, setKept] = useState({ version: '', rows });

  if (!isPending && version !== kept.version) {
    setKept({ version, rows });
  }

  return {
    isPending: isPending && kept.rows.length === 0,
    error: queries.find((query) => query.error)?.error,
    rows: isPending ? kept.rows : rows,
  };
}
