CREATE TABLE "data_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"alert_rule_id" text,
	"widget_id" text,
	"device_id" text,
	"location_id" text,
	"template_id" text,
	"include_child_locations" boolean DEFAULT true NOT NULL,
	CONSTRAINT "data_sources_one_owner_check" CHECK (num_nonnulls("data_sources"."alert_rule_id", "data_sources"."widget_id") = 1),
	CONSTRAINT "data_sources_one_target_check" CHECK (num_nonnulls("data_sources"."device_id", "data_sources"."location_id", "data_sources"."template_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "timezone" text DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "day_start" time DEFAULT '00:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "email_reports" ADD COLUMN "dashboard_id" text;--> statement-breakpoint
ALTER TABLE "email_reports" ADD COLUMN "message" text;--> statement-breakpoint
ALTER TABLE "data_sources" ADD CONSTRAINT "data_sources_alert_rule_same_organization_fk" FOREIGN KEY ("organization_id","alert_rule_id") REFERENCES "public"."alert_rules"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_sources" ADD CONSTRAINT "data_sources_widget_same_organization_fk" FOREIGN KEY ("organization_id","widget_id") REFERENCES "public"."dashboard_widgets"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_sources" ADD CONSTRAINT "data_sources_device_same_organization_fk" FOREIGN KEY ("organization_id","device_id") REFERENCES "public"."devices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_sources" ADD CONSTRAINT "data_sources_location_same_organization_fk" FOREIGN KEY ("organization_id","location_id") REFERENCES "public"."locations"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_sources" ADD CONSTRAINT "data_sources_template_same_organization_fk" FOREIGN KEY ("organization_id","template_id") REFERENCES "public"."device_templates"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "data_sources_owner_target_unique" ON "data_sources" USING btree (coalesce("alert_rule_id", "widget_id"),coalesce("device_id", "location_id", "template_id"));--> statement-breakpoint
CREATE INDEX "data_sources_alert_rule_idx" ON "data_sources" USING btree ("alert_rule_id");--> statement-breakpoint
CREATE INDEX "data_sources_widget_idx" ON "data_sources" USING btree ("widget_id");--> statement-breakpoint
CREATE INDEX "data_sources_device_idx" ON "data_sources" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "data_sources_location_idx" ON "data_sources" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "data_sources_template_idx" ON "data_sources" USING btree ("template_id");