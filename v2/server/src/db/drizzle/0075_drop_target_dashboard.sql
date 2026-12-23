ALTER TABLE "targets" DROP CONSTRAINT "targets_one_owner_check";--> statement-breakpoint
ALTER TABLE "targets" DROP CONSTRAINT "targets_dashboard_same_organization_fk";
--> statement-breakpoint
DROP INDEX "targets_dashboard_idx";--> statement-breakpoint
ALTER TABLE "targets" DROP COLUMN "dashboard_id";--> statement-breakpoint
ALTER TABLE "targets" ADD CONSTRAINT "targets_one_owner_check" CHECK (num_nonnulls("targets"."alert_rule_id", "targets"."widget_id") = 1);