ALTER TABLE "alert_states" DROP CONSTRAINT "alert_states_status_check";--> statement-breakpoint
ALTER TABLE "alert_events" ALTER COLUMN "threshold" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_rules" ALTER COLUMN "metric_key" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_rules" ALTER COLUMN "threshold" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD COLUMN "condition_type" text DEFAULT 'threshold' NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD COLUMN "recovery_threshold" numeric(30, 10);--> statement-breakpoint
ALTER TABLE "alert_rules" ADD COLUMN "trigger_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD COLUMN "offline_minutes" integer;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD COLUMN "active_hours" text DEFAULT 'always' NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_states" ADD COLUMN "pending_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_condition_type_check" CHECK ("alert_rules"."condition_type" in ('threshold', 'offline'));--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_active_hours_check" CHECK ("alert_rules"."active_hours" in ('always', 'shifts'));--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_trigger_minutes_check" CHECK ("alert_rules"."trigger_minutes" between 0 and 1440);--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_offline_minutes_check" CHECK ("alert_rules"."offline_minutes" is null or "alert_rules"."offline_minutes" between 1 and 10080);--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_threshold_complete_check" CHECK ("alert_rules"."condition_type" <> 'threshold' or ("alert_rules"."metric_key" is not null and "alert_rules"."threshold" is not null));--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_offline_complete_check" CHECK ("alert_rules"."condition_type" <> 'offline' or "alert_rules"."offline_minutes" is not null);--> statement-breakpoint
ALTER TABLE "alert_states" ADD CONSTRAINT "alert_states_pending_since_check" CHECK (("alert_states"."status" = 'pending') = ("alert_states"."pending_since" is not null));--> statement-breakpoint
ALTER TABLE "alert_states" ADD CONSTRAINT "alert_states_status_check" CHECK ("alert_states"."status" in ('ok', 'pending', 'firing'));