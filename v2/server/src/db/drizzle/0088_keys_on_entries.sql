CREATE TABLE "entry_values" (
	"id" text PRIMARY KEY NOT NULL,
	"stop_id" text,
	"reject_id" text,
	"parameter_id" text NOT NULL,
	"value_text" text,
	"value_number" double precision,
	CONSTRAINT "entry_values_stop_parameter_unique" UNIQUE("stop_id","parameter_id"),
	CONSTRAINT "entry_values_reject_parameter_unique" UNIQUE("reject_id","parameter_id"),
	CONSTRAINT "entry_values_one_entry_check" CHECK (num_nonnulls("entry_values"."stop_id", "entry_values"."reject_id") = 1),
	CONSTRAINT "entry_values_one_value_check" CHECK (num_nonnulls("entry_values"."value_text", "entry_values"."value_number") = 1)
);
--> statement-breakpoint
ALTER TABLE "alert_rules" DROP CONSTRAINT "alert_rules_operator_check";--> statement-breakpoint
ALTER TABLE "device_stops" DROP CONSTRAINT "device_stops_reason_same_organization_fk";
--> statement-breakpoint
DROP INDEX "device_stops_organization_reason_idx";--> statement-breakpoint
ALTER TABLE "alert_rules" ALTER COLUMN "threshold" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_events" ADD COLUMN "value_text" text;--> statement-breakpoint
ALTER TABLE "alert_states" ADD COLUMN "value_text" text;--> statement-breakpoint
ALTER TABLE "parameters" ADD COLUMN "recorded_on" text DEFAULT 'machine' NOT NULL;--> statement-breakpoint
ALTER TABLE "template_parameters" ADD COLUMN "required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "entry_values" ADD CONSTRAINT "entry_values_stop_id_device_stops_id_fk" FOREIGN KEY ("stop_id") REFERENCES "public"."device_stops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_values" ADD CONSTRAINT "entry_values_reject_id_job_rejects_id_fk" FOREIGN KEY ("reject_id") REFERENCES "public"."job_rejects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_values" ADD CONSTRAINT "entry_values_parameter_id_parameters_id_fk" FOREIGN KEY ("parameter_id") REFERENCES "public"."parameters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entry_values_parameter_idx" ON "entry_values" USING btree ("parameter_id");--> statement-breakpoint
-- The two reasons become ordinary keys, asked on a stop and on a reject.
UPDATE "parameters" SET "recorded_on" = CASE "key" WHEN 'stop_reason' THEN 'stop' ELSE 'reject' END, "position" = 1
WHERE "key" IN ('stop_reason', 'reject_reason') AND "organization_id" IS NULL;--> statement-breakpoint
INSERT INTO "entry_values" ("id", "stop_id", "parameter_id", "value_text")
SELECT gen_random_uuid()::text, s."id", o."parameter_id", o."name"
FROM "device_stops" s JOIN "parameter_options" o ON o."id" = s."reason_id";--> statement-breakpoint
INSERT INTO "entry_values" ("id", "reject_id", "parameter_id", "value_text")
SELECT gen_random_uuid()::text, r."id", p."id", r."reason"
FROM "job_rejects" r JOIN "parameters" p ON p."key" = 'reject_reason' AND p."organization_id" IS NULL
WHERE r."reason" IS NOT NULL;--> statement-breakpoint
-- Machines that can stop keep asking why, and those that take rejects keep offering a reason.
INSERT INTO "template_parameters" ("id", "template_id", "parameter_id", "required")
SELECT gen_random_uuid()::text, t."id", p."id", p."key" = 'stop_reason'
FROM "device_templates" t JOIN "parameters" p ON p."organization_id" IS NULL
WHERE (p."key" = 'stop_reason' AND (t."run_rule" IS NOT NULL OR EXISTS (
    SELECT 1 FROM "device_stops" s JOIN "devices" d ON d."id" = s."device_id" WHERE d."template_id" = t."id")))
  OR (p."key" = 'reject_reason' AND EXISTS (
    SELECT 1 FROM "template_parameters" tp JOIN "parameters" r ON r."id" = tp."parameter_id"
    WHERE tp."template_id" = t."id" AND r."key" = 'rejected' AND r."organization_id" IS NULL));--> statement-breakpoint
ALTER TABLE "device_stops" DROP COLUMN "reason_id";--> statement-breakpoint
ALTER TABLE "job_rejects" DROP COLUMN "reason";--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_limit_check" CHECK (("alert_rules"."operator" = 'changed') = ("alert_rules"."threshold" is null));--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_changed_instant_check" CHECK ("alert_rules"."operator" <> 'changed' or "alert_rules"."frequency" = 'instant');--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_operator_check" CHECK ("alert_rules"."operator" in ('above', 'at_or_above', 'below', 'at_or_below', 'changed'));--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_recorded_on_check" CHECK ("parameters"."recorded_on" in ('machine', 'stop', 'reject'));--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_entry_rules_check" CHECK ("parameters"."recorded_on" = 'machine' or ("parameters"."kind" = 'context' and not "parameters"."starts_job" and not "parameters"."outlasts_job"));