-- The built-in "count" is what a device counted since its last report, not a running total.
UPDATE "parameters" SET "kind" = 'reading' WHERE "organization_id" IS NULL AND "key" = 'count';--> statement-breakpoint
-- Saved "change over period" charts of it become a plain total.
UPDATE "dashboard_widgets" SET "aggregation" = 'sum' WHERE "metric_key" = 'count' AND "aggregation" = 'increase';
