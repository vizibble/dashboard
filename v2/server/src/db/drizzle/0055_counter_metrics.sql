ALTER TABLE "dashboard_widgets" DROP CONSTRAINT "dashboard_widgets_aggregation_check";--> statement-breakpoint
ALTER TABLE "dashboard_widget_metrics" DROP CONSTRAINT "dashboard_widget_metrics_aggregation_check";--> statement-breakpoint
ALTER TABLE "email_report_block_metrics" DROP CONSTRAINT "email_report_block_metrics_aggregation_check";--> statement-breakpoint
ALTER TABLE "metric_definitions" ADD COLUMN "is_counter" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD CONSTRAINT "dashboard_widgets_aggregation_check" CHECK ("dashboard_widgets"."aggregation" in ('latest', 'raw', 'avg', 'min', 'max', 'sum', 'count', 'increase'));--> statement-breakpoint
ALTER TABLE "dashboard_widget_metrics" ADD CONSTRAINT "dashboard_widget_metrics_aggregation_check" CHECK ("dashboard_widget_metrics"."aggregation" in ('latest', 'raw', 'avg', 'min', 'max', 'sum', 'count', 'increase'));--> statement-breakpoint
ALTER TABLE "metric_definitions" ADD CONSTRAINT "metric_definitions_counter_numeric_check" CHECK (not "metric_definitions"."is_counter" or "metric_definitions"."data_type" in ('number', 'integer'));--> statement-breakpoint
ALTER TABLE "email_report_block_metrics" ADD CONSTRAINT "email_report_block_metrics_aggregation_check" CHECK ("email_report_block_metrics"."aggregation" in ('latest', 'avg', 'min', 'max', 'sum', 'count', 'increase'));--> statement-breakpoint
UPDATE "metric_definitions" SET "is_counter" = true WHERE "organization_id" IS NULL AND "key" IN ('count', 'energy');
