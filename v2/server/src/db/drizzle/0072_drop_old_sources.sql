DROP TABLE "alert_rule_sources" CASCADE;--> statement-breakpoint
DROP TABLE "dashboard_widget_metrics" CASCADE;--> statement-breakpoint
DROP TABLE "dashboard_widget_sources" CASCADE;--> statement-breakpoint
DROP TABLE "organisation_settings" CASCADE;--> statement-breakpoint
DROP TABLE "email_report_blocks" CASCADE;--> statement-breakpoint
DROP TABLE "email_report_block_metrics" CASCADE;--> statement-breakpoint
DROP TABLE "email_report_block_sources" CASCADE;--> statement-breakpoint
ALTER TABLE "alert_rules" ALTER COLUMN "metric_key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ALTER COLUMN "metric_key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "email_reports" ALTER COLUMN "dashboard_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "email_reports" ADD CONSTRAINT "email_reports_dashboard_same_organization_fk" FOREIGN KEY ("organization_id","dashboard_id") REFERENCES "public"."dashboards"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_reports_dashboard_idx" ON "email_reports" USING btree ("dashboard_id");--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "formula";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "unit_override";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" DROP COLUMN "formula";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" DROP COLUMN "unit_override";--> statement-breakpoint
ALTER TABLE "email_reports" DROP COLUMN "email_title";--> statement-breakpoint
ALTER TABLE "email_reports" DROP COLUMN "preview_text";--> statement-breakpoint
ALTER TABLE "email_reports" DROP COLUMN "sender_name";--> statement-breakpoint
ALTER TABLE "email_reports" DROP COLUMN "brand_color";--> statement-breakpoint
ALTER TABLE "email_reports" DROP COLUMN "footer_text";