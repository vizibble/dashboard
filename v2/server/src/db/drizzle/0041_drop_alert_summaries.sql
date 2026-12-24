ALTER TABLE "alert_rules" DROP CONSTRAINT "alert_rules_frequency_check";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP CONSTRAINT "alert_rules_calculation_check";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP CONSTRAINT "alert_rules_instant_latest_check";--> statement-breakpoint
DROP INDEX "alert_rules_organization_frequency_idx";--> statement-breakpoint
CREATE INDEX "alert_rules_organization_enabled_idx" ON "alert_rules" USING btree ("organization_id","enabled");--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "calculation";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "frequency";