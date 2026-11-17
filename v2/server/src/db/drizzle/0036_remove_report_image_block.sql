ALTER TABLE "email_report_blocks" DROP CONSTRAINT "email_report_blocks_type_check";--> statement-breakpoint
ALTER TABLE "email_report_blocks" DROP COLUMN "image_url";--> statement-breakpoint
ALTER TABLE "email_report_blocks" DROP COLUMN "alt";--> statement-breakpoint
ALTER TABLE "email_report_blocks" DROP COLUMN "width";--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_type_check" CHECK ("email_report_blocks"."type" in ('heading', 'text', 'kpi', 'chart', 'table', 'device_status', 'button', 'divider', 'spacer'));