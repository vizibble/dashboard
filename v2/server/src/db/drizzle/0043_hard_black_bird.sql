ALTER TABLE "alert_rules" DROP CONSTRAINT "alert_rules_condition_type_check";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP CONSTRAINT "alert_rules_active_hours_check";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP CONSTRAINT "alert_rules_trigger_minutes_check";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP CONSTRAINT "alert_rules_offline_minutes_check";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP CONSTRAINT "alert_rules_threshold_complete_check";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP CONSTRAINT "alert_rules_offline_complete_check";--> statement-breakpoint
ALTER TABLE "alert_states" DROP CONSTRAINT "alert_states_pending_since_check";--> statement-breakpoint
ALTER TABLE "alert_states" DROP CONSTRAINT "alert_states_status_check";--> statement-breakpoint
ALTER TABLE "alert_rules" ALTER COLUMN "metric_key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_rules" ALTER COLUMN "threshold" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "condition_type";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "recovery_threshold";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "trigger_minutes";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "offline_minutes";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "active_hours";--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "notify_on_resolve";--> statement-breakpoint
ALTER TABLE "alert_states" DROP COLUMN "pending_since";--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_frequency_check" CHECK ("alert_rules"."frequency" in ('instant', 'hourly', 'daily', 'weekly'));--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_calculation_check" CHECK ("alert_rules"."calculation" in ('latest', 'avg', 'min', 'max', 'sum'));--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_calculation_matches_frequency_check" CHECK (("alert_rules"."frequency" = 'instant') = ("alert_rules"."calculation" = 'latest'));--> statement-breakpoint
ALTER TABLE "alert_states" ADD CONSTRAINT "alert_states_status_check" CHECK ("alert_states"."status" in ('ok', 'firing'));