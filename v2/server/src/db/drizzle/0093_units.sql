ALTER TABLE "device_templates" ADD COLUMN "output_metric_key" text;--> statement-breakpoint
ALTER TABLE "parameters" ADD COLUMN "adds_up" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_adds_up_check" CHECK (not "parameters"."adds_up" or ("parameters"."kind" in ('reading', 'calculated') and "parameters"."data_type" in ('number', 'integer')));--> statement-breakpoint
-- The built-in count is what was counted since the last report (0092).
UPDATE "parameters" SET "adds_up" = true WHERE "organization_id" IS NULL AND "key" = 'count' AND "kind" = 'reading';
