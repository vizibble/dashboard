ALTER TABLE "alert_rules" ADD COLUMN "frequency" text DEFAULT 'instant' NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD COLUMN "calculation" text DEFAULT 'latest' NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD COLUMN "last_period_end" timestamp with time zone;