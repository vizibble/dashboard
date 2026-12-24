ALTER TABLE "jobs" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "jobs" CASCADE;--> statement-breakpoint
ALTER TABLE "device_templates" DROP CONSTRAINT "device_templates_counts_per_unit_check";--> statement-breakpoint
ALTER TABLE "device_templates" DROP CONSTRAINT "device_templates_ideal_per_hour_check";--> statement-breakpoint
ALTER TABLE "device_templates" DROP COLUMN "unit";--> statement-breakpoint
ALTER TABLE "device_templates" DROP COLUMN "counts_per_unit";--> statement-breakpoint
ALTER TABLE "device_templates" DROP COLUMN "ideal_per_hour";