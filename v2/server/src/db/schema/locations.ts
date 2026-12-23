import { relations, sql } from 'drizzle-orm';
import { boolean, check, foreignKey, index, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

import { device } from './devices';
import { organization } from './organisation';

export const location = pgTable(
  'locations',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, {
        onDelete: 'cascade',
      }),
    parentId: text('parent_id'),
    name: text('name').notNull(),
    canHaveChildren: boolean('can_have_children').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    // Target of the composite (organization_id, id) foreign keys that keep children and devices in-org.
    unique('locations_organization_id_id_unique').on(table.organizationId, table.id),
    foreignKey({
      name: 'locations_parent_same_organization_fk',
      columns: [table.organizationId, table.parentId],
      foreignColumns: [table.organizationId, table.id],
    }).onDelete('restrict'),
    unique('locations_organization_parent_name_unique')
      .on(table.organizationId, table.parentId, table.name)
      .nullsNotDistinct(),
    check('locations_no_self_parent_check', sql`${table.id} <> ${table.parentId}`),
    index('locations_organization_parent_idx').on(table.organizationId, table.parentId),
  ],
);

export const locationRelations = relations(location, ({ one, many }) => ({
  organization: one(organization, {
    fields: [location.organizationId],
    references: [organization.id],
  }),
  parent: one(location, {
    fields: [location.parentId],
    references: [location.id],
    relationName: 'locationHierarchy',
  }),
  children: many(location, { relationName: 'locationHierarchy' }),
  devices: many(device),
}));
