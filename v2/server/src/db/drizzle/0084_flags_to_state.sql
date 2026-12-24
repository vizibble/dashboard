CREATE TABLE "default_dashboards" (
	"organization_id" text NOT NULL,
	"scope_id" text NOT NULL,
	"dashboard_id" text NOT NULL,
	CONSTRAINT "default_dashboards_organization_id_scope_id_pk" PRIMARY KEY("organization_id","scope_id")
);--> statement-breakpoint
ALTER TABLE "parameters" DROP CONSTRAINT "parameters_kind_check";--> statement-breakpoint
ALTER TABLE "parameters" DROP CONSTRAINT "parameters_counter_numeric_check";--> statement-breakpoint
DROP INDEX "alert_rules_organization_enabled_idx";--> statement-breakpoint
DROP INDEX "dashboards_default_unique";--> statement-breakpoint
DROP INDEX "locations_organization_parent_idx";--> statement-breakpoint
DROP INDEX "email_reports_organization_idx";--> statement-breakpoint
ALTER TABLE "alert_rules" ADD COLUMN "paused_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "dashboards" ADD COLUMN "scope_id" text GENERATED ALWAYS AS (coalesce(location_id, device_id, template_id, organization_id)) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD COLUMN "group_by" text DEFAULT 'device';--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD COLUMN "compare_to" text DEFAULT 'previous_period';--> statement-breakpoint
ALTER TABLE "job_cards" ADD COLUMN "status" text DEFAULT 'running' NOT NULL;--> statement-breakpoint
ALTER TABLE "email_reports" ADD COLUMN "paused_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "default_dashboards_dashboard_idx" ON "default_dashboards" USING btree ("dashboard_id");--> statement-breakpoint
ALTER TABLE "dashboards" ADD CONSTRAINT "dashboards_organization_id_id_scope_unique" UNIQUE("organization_id","id","scope_id");--> statement-breakpoint
ALTER TABLE "default_dashboards" ADD CONSTRAINT "default_dashboards_dashboard_same_scope_fk" FOREIGN KEY ("organization_id","dashboard_id","scope_id") REFERENCES "public"."dashboards"("organization_id","id","scope_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Copy the old flags into the new columns.
UPDATE "alert_rules" SET "paused_at" = "updated_at" WHERE NOT "enabled";--> statement-breakpoint
UPDATE "email_reports" SET "paused_at" = "updated_at" WHERE NOT "enabled";--> statement-breakpoint
UPDATE "dashboard_widgets" SET "group_by" = NULL WHERE NOT "split_by_device";--> statement-breakpoint
UPDATE "dashboard_widgets" SET "compare_to" = NULL WHERE NOT "compare_previous";--> statement-breakpoint
UPDATE "job_cards" SET "status" = CASE WHEN "paused" THEN 'paused' ELSE 'ended' END WHERE "ended_at" IS NOT NULL;--> statement-breakpoint
UPDATE "parameters" SET "kind" = 'counter' WHERE "is_counter";--> statement-breakpoint
INSERT INTO "default_dashboards" ("organization_id", "scope_id", "dashboard_id") SELECT "organization_id", "scope_id", "id" FROM "dashboards" WHERE "is_default";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD CONSTRAINT "dashboard_widgets_group_by_check" CHECK ("dashboard_widgets"."group_by" in ('device'));--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD CONSTRAINT "dashboard_widgets_compare_to_check" CHECK ("dashboard_widgets"."compare_to" in ('previous_period'));--> statement-breakpoint
ALTER TABLE "job_cards" ADD CONSTRAINT "job_cards_status_check" CHECK ("job_cards"."status" in ('running', 'paused', 'ended'));--> statement-breakpoint
ALTER TABLE "job_cards" ADD CONSTRAINT "job_cards_running_check" CHECK (("job_cards"."status" = 'running') = ("job_cards"."ended_at" is null));--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_kind_check" CHECK ("parameters"."kind" in ('reading', 'counter', 'context', 'calculated'));--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_counter_numeric_check" CHECK ("parameters"."kind" <> 'counter' or "parameters"."data_type" in ('number', 'integer'));