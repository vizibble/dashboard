ALTER TABLE "data_sources" RENAME TO "targets";--> statement-breakpoint
ALTER TABLE "targets" ADD COLUMN "dashboard_id" text;--> statement-breakpoint
ALTER TABLE "targets" DROP CONSTRAINT "data_sources_one_owner_check";--> statement-breakpoint
ALTER TABLE "targets" ADD CONSTRAINT "targets_one_owner_check" CHECK (num_nonnulls("targets"."alert_rule_id","targets"."widget_id","targets"."dashboard_id") = 1);--> statement-breakpoint
ALTER TABLE "targets" ADD CONSTRAINT "targets_dashboard_same_organization_fk" FOREIGN KEY ("organization_id","dashboard_id") REFERENCES "public"."dashboards"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "targets_dashboard_idx" ON "targets" ("dashboard_id");
