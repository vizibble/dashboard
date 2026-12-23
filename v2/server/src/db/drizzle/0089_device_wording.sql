ALTER TABLE "parameters" DROP CONSTRAINT "parameters_recorded_on_check";--> statement-breakpoint
ALTER TABLE "parameters" DROP CONSTRAINT "parameters_entry_rules_check";--> statement-breakpoint
UPDATE "parameters" SET "recorded_on" = 'device' WHERE "recorded_on" = 'machine';--> statement-breakpoint
ALTER TABLE "parameters" ALTER COLUMN "recorded_on" SET DEFAULT 'device';--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_recorded_on_check" CHECK ("parameters"."recorded_on" in ('device', 'stop', 'reject'));--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_entry_rules_check" CHECK ("parameters"."recorded_on" = 'device' or ("parameters"."kind" = 'context' and not "parameters"."starts_job" and not "parameters"."outlasts_job"));