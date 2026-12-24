-- Alert and widget sources move into one table; ids are kept.
INSERT INTO "data_sources" ("id", "organization_id", "alert_rule_id", "device_id", "location_id", "template_id", "include_child_locations")
SELECT id, organization_id, rule_id, device_id, location_id, template_id, include_child_locations FROM "alert_rule_sources";--> statement-breakpoint
INSERT INTO "data_sources" ("id", "organization_id", "widget_id", "device_id", "location_id", "template_id", "include_child_locations")
SELECT id, organization_id, widget_id, device_id, location_id, template_id, include_child_locations FROM "dashboard_widget_sources";--> statement-breakpoint
-- Organisation settings move onto the organisation.
UPDATE "organization" o SET "timezone" = s.timezone, "day_start" = s.day_start
FROM "organisation_settings" s WHERE s.organization_id = o.id;--> statement-breakpoint
-- A report now emails a dashboard: its organisation's default dashboard, else its first one.
UPDATE "email_reports" r SET "dashboard_id" = (
  SELECT d.id FROM "dashboards" d WHERE d.organization_id = r.organization_id
  ORDER BY d.is_default DESC, d.created_at LIMIT 1
);--> statement-breakpoint
DELETE FROM "email_reports" WHERE "dashboard_id" IS NULL;--> statement-breakpoint
-- Formula widgets and alerts are gone; none had only a formula, but remove any that would break.
DELETE FROM "dashboard_widgets" WHERE "metric_key" IS NULL;--> statement-breakpoint
DELETE FROM "alert_rules" WHERE "metric_key" IS NULL;--> statement-breakpoint
-- Leftover tables no code uses.
DROP TABLE IF EXISTS "device_events" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "event_types" CASCADE;
