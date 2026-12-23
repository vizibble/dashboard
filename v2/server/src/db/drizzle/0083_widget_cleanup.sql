ALTER TABLE "dashboard_widgets" DROP CONSTRAINT "dashboard_widgets_map_metrics_check";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" DROP CONSTRAINT "dashboard_widgets_type_check";--> statement-breakpoint
-- Saved widgets of the removed chart types become the closest one that stayed.
UPDATE "dashboard_widgets" SET "type" = 'line' WHERE "type" = 'area';--> statement-breakpoint
UPDATE "dashboard_widgets" SET "type" = 'kpi', "aggregation" = CASE WHEN "aggregation" = 'raw' THEN 'latest' ELSE "aggregation" END WHERE "type" IN ('stat', 'linear', 'indicator');--> statement-breakpoint
UPDATE "dashboard_widgets" SET "type" = 'gauge', "split_by_device" = false WHERE "type" IN ('radial', 'thermometer', 'level', 'battery', 'compass');--> statement-breakpoint
UPDATE "dashboard_widgets" SET "type" = 'table', "aggregation" = 'latest' WHERE "type" = 'map';--> statement-breakpoint
ALTER TABLE "dashboard_widgets" DROP COLUMN "latitude_metric";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" DROP COLUMN "longitude_metric";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD CONSTRAINT "dashboard_widgets_type_check" CHECK ("dashboard_widgets"."type" in ('kpi', 'gauge', 'donut', 'line', 'bar', 'state', 'table', 'status', 'activity', 'oee', 'losses', 'breakdown'));