ALTER TABLE "email_report_blocks" DROP CONSTRAINT IF EXISTS "email_report_blocks_type_check";--> statement-breakpoint
ALTER TABLE "alert_rules" ALTER COLUMN "metric_key" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ALTER COLUMN "metric_key" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ALTER COLUMN "aggregation" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD COLUMN IF NOT EXISTS "formula" text;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD COLUMN IF NOT EXISTS "unit_override" text;--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD COLUMN IF NOT EXISTS "formula" text;--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD COLUMN IF NOT EXISTS "unit_override" text;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN IF NOT EXISTS "email_logo" text;--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD COLUMN IF NOT EXISTS "image_url" text;--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD COLUMN IF NOT EXISTS "image_email_url" text;--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD COLUMN IF NOT EXISTS "image_alt" text;--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD COLUMN IF NOT EXISTS "image_width" integer;--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD COLUMN IF NOT EXISTS "formula" text;--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD COLUMN IF NOT EXISTS "unit_override" text;--> statement-breakpoint
ALTER TABLE "email_report_block_metrics" ADD COLUMN IF NOT EXISTS "formula" text;--> statement-breakpoint
ALTER TABLE "email_report_block_metrics" ADD COLUMN IF NOT EXISTS "unit_override" text;--> statement-breakpoint
ALTER TABLE "email_report_blocks" DROP CONSTRAINT IF EXISTS "email_report_blocks_image_width_check";--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_image_width_check" CHECK ("email_report_blocks"."image_width" is null or "email_report_blocks"."image_width" between 10 and 100);--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_type_check" CHECK ("email_report_blocks"."type" in ('heading', 'text', 'image', 'kpi', 'chart', 'table', 'device_status', 'button', 'divider', 'spacer'));