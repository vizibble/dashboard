import { and, asc, eq, getTableColumns, gt, inArray, isNull, or, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  dashboard,
  dashboardShareLink,
  dashboardWidget,
  dashboardWidgetThreshold,
  defaultDashboard,
  target,
} from '@/db/schema';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type DashboardRow = typeof dashboard.$inferSelect & { isDefault: boolean };

const dashboardColumns = {
  ...getTableColumns(dashboard),
  isDefault: sql<boolean>`exists (select 1 from ${defaultDashboard} where ${defaultDashboard.dashboardId} = ${dashboard.id})`,
};

export type WidgetValues = Omit<
  typeof dashboardWidget.$inferInsert,
  'id' | 'organizationId' | 'dashboardId' | 'createdAt' | 'updatedAt'
>;
export type SourceValues = {
  deviceId: string | null;
  locationId: string | null;
  templateId: string | null;
};
export type ThresholdValues = {
  value: string;
  color: string;
  label: string | null;
};

/** Dashboards a member may see: shared ones plus their own private ones. */
const visibleTo = (userId: string) =>
  or(eq(dashboard.visibility, 'organisation'), eq(dashboard.createdBy, userId));

export function listDashboardsQuery(
  organisationId: string,
  userId: string,
  filters: {
    scope?: string;
    locationId?: string;
    deviceId?: string;
    templateId?: string;
  },
) {
  const conditions = [eq(dashboard.organizationId, organisationId), visibleTo(userId)];

  if (filters.scope) {
    conditions.push(eq(dashboard.scope, filters.scope));
  }
  if (filters.locationId) {
    conditions.push(eq(dashboard.locationId, filters.locationId));
  }
  if (filters.deviceId) {
    conditions.push(eq(dashboard.deviceId, filters.deviceId));
  }
  if (filters.templateId) {
    conditions.push(eq(dashboard.templateId, filters.templateId));
  }

  // A deleted template takes its dashboards with it, as the delete dialog says.
  conditions.push(
    sql`not exists (select 1 from device_templates t where t.id = ${dashboard.templateId} and t.deleted_at is not null)`,
  );

  return db
    .select(dashboardColumns)
    .from(dashboard)
    .where(and(...conditions))
    .orderBy(sql`${dashboardColumns.isDefault} desc`, asc(dashboard.name));
}

export async function findDashboardQuery(id: string, organisationId: string, userId: string) {
  const [row] = await db
    .select(dashboardColumns)
    .from(dashboard)
    .where(and(eq(dashboard.id, id), eq(dashboard.organizationId, organisationId), visibleTo(userId)))
    .limit(1);

  return row;
}

/** Any dashboard of the organisation, whoever can see it; for reports. */
export async function findOrganisationDashboardQuery(id: string, organisationId: string) {
  const [row] = await db
    .select(dashboardColumns)
    .from(dashboard)
    .where(and(eq(dashboard.id, id), eq(dashboard.organizationId, organisationId)))
    .limit(1);

  return row;
}

/** Makes this the scope's default in place of any other, or stops it being the default. */
async function setDefault(tx: Tx, row: typeof dashboard.$inferSelect, isDefault: boolean) {
  if (isDefault) {
    await tx
      .insert(defaultDashboard)
      .values({ organizationId: row.organizationId, scopeId: row.scopeId, dashboardId: row.id })
      .onConflictDoUpdate({
        target: [defaultDashboard.organizationId, defaultDashboard.scopeId],
        set: { dashboardId: row.id },
      });
  } else {
    await tx.delete(defaultDashboard).where(eq(defaultDashboard.dashboardId, row.id));
  }
}

export function insertDashboardQuery(
  values: typeof dashboard.$inferInsert,
  isDefault: boolean,
): Promise<DashboardRow> {
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(dashboard).values(values).returning();

    if (!row) {
      throw new Error('Failed to create the dashboard');
    }
    if (isDefault) {
      await setDefault(tx, row, true);
    }

    return { ...row, isDefault };
  });
}

/** `isDefault` undefined leaves the default as it is. */
export function updateDashboardQuery(
  current: DashboardRow,
  values: Partial<typeof dashboard.$inferInsert>,
  isDefault?: boolean,
): Promise<DashboardRow | undefined> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(dashboard)
      .set({ ...values, updatedAt: new Date() })
      .where(and(eq(dashboard.id, current.id), eq(dashboard.organizationId, current.organizationId)))
      .returning();

    if (!row) {
      return undefined;
    }
    if (isDefault !== undefined) {
      await setDefault(tx, row, isDefault);
    }

    return { ...row, isDefault: isDefault ?? current.isDefault };
  });
}

export async function removeDashboardQuery(id: string, organisationId: string) {
  const [row] = await db
    .delete(dashboard)
    .where(and(eq(dashboard.id, id), eq(dashboard.organizationId, organisationId)))
    .returning({ id: dashboard.id });

  return row;
}

// Widgets

/** Widgets with their sources and thresholds in three queries, not one per widget. */
export async function listWidgetsQuery(dashboardId: string, organisationId: string) {
  const widgets = await db
    .select()
    .from(dashboardWidget)
    .where(
      and(eq(dashboardWidget.dashboardId, dashboardId), eq(dashboardWidget.organizationId, organisationId)),
    )
    .orderBy(asc(dashboardWidget.y), asc(dashboardWidget.x), asc(dashboardWidget.createdAt));

  if (widgets.length === 0) {
    return [];
  }

  const ids = widgets.map((widget) => widget.id);

  const [sources, thresholds] = await Promise.all([
    db.select().from(target).where(inArray(target.widgetId, ids)),
    db
      .select()
      .from(dashboardWidgetThreshold)
      .where(inArray(dashboardWidgetThreshold.widgetId, ids))
      .orderBy(asc(dashboardWidgetThreshold.value)),
  ]);

  const sourcesBy = new Map<string, typeof sources>();

  for (const source of sources) {
    const widgetId = source.widgetId;

    if (!widgetId) {
      continue;
    }
    const list = sourcesBy.get(widgetId);

    if (list) {
      list.push(source);
    } else {
      sourcesBy.set(widgetId, [source]);
    }
  }
  const thresholdsBy = new Map<string, typeof thresholds>();

  for (const threshold of thresholds) {
    const list = thresholdsBy.get(threshold.widgetId);

    if (list) {
      list.push(threshold);
    } else {
      thresholdsBy.set(threshold.widgetId, [threshold]);
    }
  }

  return widgets.map((widget) => ({
    ...widget,
    sources: sourcesBy.get(widget.id) ?? [],
    thresholds: thresholdsBy.get(widget.id) ?? [],
  }));
}

export async function findWidgetQuery(id: string, dashboardId: string, organisationId: string) {
  const [row] = await db
    .select({ id: dashboardWidget.id })
    .from(dashboardWidget)
    .where(
      and(
        eq(dashboardWidget.id, id),
        eq(dashboardWidget.dashboardId, dashboardId),
        eq(dashboardWidget.organizationId, organisationId),
      ),
    )
    .limit(1);

  return row;
}

async function replaceWidgetChildren(
  tx: Tx,
  organisationId: string,
  widgetId: string,
  sources: SourceValues[] | undefined,
  thresholds: ThresholdValues[] | undefined,
) {
  if (sources) {
    await tx.delete(target).where(eq(target.widgetId, widgetId));
    if (sources.length > 0) {
      await tx.insert(target).values(
        sources.map((source) => ({
          ...source,
          id: crypto.randomUUID(),
          organizationId: organisationId,
          widgetId,
        })),
      );
    }
  }
  if (thresholds) {
    await tx.delete(dashboardWidgetThreshold).where(eq(dashboardWidgetThreshold.widgetId, widgetId));
    if (thresholds.length > 0) {
      await tx.insert(dashboardWidgetThreshold).values(
        thresholds.map((threshold) => ({
          ...threshold,
          id: crypto.randomUUID(),
          organizationId: organisationId,
          widgetId,
        })),
      );
    }
  }
}

export function insertWidgetQuery(
  organisationId: string,
  dashboardId: string,
  values: WidgetValues,
  sources: SourceValues[],
  thresholds: ThresholdValues[],
) {
  return db.transaction(async (tx) => {
    const id = crypto.randomUUID();

    // New widgets go below everything else, at the left edge.
    const [next] = await tx
      .select({
        value: sql<number>`coalesce(max(${dashboardWidget.y} + ${dashboardWidget.height}), 0)::int`,
      })
      .from(dashboardWidget)
      .where(eq(dashboardWidget.dashboardId, dashboardId));

    await tx.insert(dashboardWidget).values({
      ...values,
      id,
      organizationId: organisationId,
      dashboardId,
      x: 0,
      y: next?.value ?? 0,
    });
    await replaceWidgetChildren(tx, organisationId, id, sources, thresholds);
    await touchDashboard(tx, dashboardId);

    return id;
  });
}

export function updateWidgetQuery(
  organisationId: string,
  dashboardId: string,
  widgetId: string,
  values: Partial<WidgetValues>,
  sources: SourceValues[] | undefined,
  thresholds: ThresholdValues[] | undefined,
) {
  return db.transaction(async (tx) => {
    if (Object.keys(values).length > 0) {
      // A wider widget slides left rather than overflowing the 12-column grid.
      const x =
        values.width === undefined
          ? {}
          : {
              x: sql<number>`least(${dashboardWidget.x}, ${12 - values.width})`,
            };

      await tx
        .update(dashboardWidget)
        .set({ ...values, ...x })
        .where(and(eq(dashboardWidget.id, widgetId), eq(dashboardWidget.organizationId, organisationId)));
    }
    await replaceWidgetChildren(tx, organisationId, widgetId, sources, thresholds);
    await touchDashboard(tx, dashboardId);
  });
}

export function removeWidgetQuery(organisationId: string, dashboardId: string, widgetId: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .delete(dashboardWidget)
      .where(
        and(
          eq(dashboardWidget.id, widgetId),
          eq(dashboardWidget.dashboardId, dashboardId),
          eq(dashboardWidget.organizationId, organisationId),
        ),
      )
      .returning({ id: dashboardWidget.id });

    await touchDashboard(tx, dashboardId);

    return row;
  });
}

/** Saves positions and sizes for a whole dashboard at once. Unknown ids are ignored. */
export function updateLayoutQuery(
  organisationId: string,
  dashboardId: string,
  layout: {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }[],
) {
  return db.transaction(async (tx) => {
    if (layout.length > 0) {
      // One JSON parameter unpacked by Postgres: drizzle expands JS arrays into separate
      // parameters, so per-column arrays don't bind correctly.
      const rows = JSON.stringify(layout.map(({ id, x, y, width, height }) => ({ id, x, y, width, height })));

      await tx.execute(sql`
        update dashboard_widgets as w
        set x = v.x, y = v.y, width = v.width, height = v.height
        from json_to_recordset(${rows}::json) as v(id text, x int, y int, width int, height int)
        where w.id = v.id
          and w.dashboard_id = ${dashboardId}
          and w.organization_id = ${organisationId}
      `);
    }
    await touchDashboard(tx, dashboardId);
  });
}

async function touchDashboard(tx: Tx, dashboardId: string) {
  await tx.update(dashboard).set({ updatedAt: new Date() }).where(eq(dashboard.id, dashboardId));
}

// Share links

export async function findShareLinkQuery(dashboardId: string, organisationId: string) {
  const [row] = await db
    .select()
    .from(dashboardShareLink)
    .where(
      and(
        eq(dashboardShareLink.dashboardId, dashboardId),
        eq(dashboardShareLink.organizationId, organisationId),
      ),
    )
    .limit(1);

  return row;
}

/** Creates the link, or replaces its token and expiry so any earlier link stops working. */
export async function replaceShareLinkQuery(values: {
  dashboardId: string;
  organisationId: string;
  token: string;
  createdBy: string;
  expiresAt: Date | null;
}) {
  const [row] = await db
    .insert(dashboardShareLink)
    .values({
      dashboardId: values.dashboardId,
      organizationId: values.organisationId,
      token: values.token,
      createdBy: values.createdBy,
      expiresAt: values.expiresAt,
    })
    .onConflictDoUpdate({
      target: dashboardShareLink.dashboardId,
      set: {
        token: values.token,
        createdBy: values.createdBy,
        expiresAt: values.expiresAt,
        createdAt: new Date(),
      },
    })
    .returning();

  return row;
}

export async function deleteShareLinkQuery(dashboardId: string, organisationId: string) {
  const rows = await db
    .delete(dashboardShareLink)
    .where(
      and(
        eq(dashboardShareLink.dashboardId, dashboardId),
        eq(dashboardShareLink.organizationId, organisationId),
      ),
    )
    .returning({ dashboardId: dashboardShareLink.dashboardId });

  return rows.length > 0;
}

/** The dashboard behind a live (unexpired) token, or undefined. */
export async function findSharedDashboardQuery(token: string) {
  const [row] = await db
    .select({ dashboard: dashboardColumns })
    .from(dashboardShareLink)
    .innerJoin(
      dashboard,
      and(
        eq(dashboard.id, dashboardShareLink.dashboardId),
        eq(dashboard.organizationId, dashboardShareLink.organizationId),
      ),
    )
    .where(
      and(
        eq(dashboardShareLink.token, token),
        or(isNull(dashboardShareLink.expiresAt), gt(dashboardShareLink.expiresAt, new Date())),
      ),
    )
    .limit(1);

  return row?.dashboard;
}
