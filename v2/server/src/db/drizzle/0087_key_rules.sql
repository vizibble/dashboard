CREATE TABLE "parameter_option_values" (
	"option_id" text NOT NULL,
	"parameter_id" text NOT NULL,
	"value_text" text,
	"value_number" double precision,
	CONSTRAINT "parameter_option_values_option_id_parameter_id_pk" PRIMARY KEY("option_id","parameter_id"),
	CONSTRAINT "parameter_option_values_one_value_check" CHECK (num_nonnulls("parameter_option_values"."value_text", "parameter_option_values"."value_number") = 1)
);
--> statement-breakpoint
ALTER TABLE "parameters" ADD COLUMN "starts_job" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "parameters" ADD COLUMN "filled_by_id" text;--> statement-breakpoint
ALTER TABLE "parameters" ADD COLUMN "outlasts_job" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "parameters" ADD COLUMN "position" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "parameter_option_values" ADD CONSTRAINT "parameter_option_values_option_id_parameter_options_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."parameter_options"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parameter_option_values" ADD CONSTRAINT "parameter_option_values_parameter_id_parameters_id_fk" FOREIGN KEY ("parameter_id") REFERENCES "public"."parameters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "parameter_option_values_parameter_idx" ON "parameter_option_values" USING btree ("parameter_id");--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_filled_by_id_parameters_id_fk" FOREIGN KEY ("filled_by_id") REFERENCES "public"."parameters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "parameters_filled_by_idx" ON "parameters" USING btree ("filled_by_id");--> statement-breakpoint
-- The built-in keys get as data what the code used to know about them.
UPDATE "parameters" p SET "starts_job" = d.starts, "outlasts_job" = d.outlasts, "position" = d.pos
FROM (VALUES ('item', true, false, 1), ('operator', false, false, 2), ('target', false, false, 3),
  ('ideal_rate', false, true, 4), ('counts_per_unit', false, true, 5), ('rejected', false, false, 6)) d(key, starts, outlasts, pos)
WHERE p."key" = d.key AND p."organization_id" IS NULL;--> statement-breakpoint
UPDATE "parameters" SET "filled_by_id" = (SELECT "id" FROM "parameters" WHERE "key" = 'item' AND "organization_id" IS NULL)
WHERE "key" IN ('ideal_rate', 'counts_per_unit') AND "organization_id" IS NULL;--> statement-breakpoint
INSERT INTO "parameter_option_values" ("option_id", "parameter_id", "value_number")
SELECT o."id", p."id", v.value
FROM "parameter_options" o
JOIN "parameters" item ON item."id" = o."parameter_id" AND item."key" = 'item' AND item."organization_id" IS NULL
CROSS JOIN LATERAL (VALUES ('ideal_rate', o."ideal_rate"), ('counts_per_unit', o."counts_per_unit")) v(key, value)
JOIN "parameters" p ON p."key" = v.key AND p."organization_id" IS NULL
WHERE v.value IS NOT NULL;--> statement-breakpoint
ALTER TABLE "parameter_options" DROP CONSTRAINT "parameter_options_rates_check";--> statement-breakpoint
ALTER TABLE "parameter_options" DROP COLUMN "ideal_rate";--> statement-breakpoint
ALTER TABLE "parameter_options" DROP COLUMN "counts_per_unit";--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_job_rules_check" CHECK ("parameters"."kind" = 'context' or not ("parameters"."starts_job" or "parameters"."outlasts_job" or "parameters"."filled_by_id" is not null));--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_filled_check" CHECK ("parameters"."filled_by_id" is null or (not "parameters"."starts_job" and "parameters"."filled_by_id" <> "parameters"."id"));