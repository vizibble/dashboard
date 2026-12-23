CREATE TABLE "context_definitions" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"data_type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "context_definitions_data_type_check" CHECK ("context_definitions"."data_type" in ('text', 'number'))
);
--> statement-breakpoint
CREATE TABLE "device_context" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"device_id" text NOT NULL,
	"context_definition_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"value_text" text,
	"value_number" double precision,
	"source" text NOT NULL,
	"set_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "device_context_device_definition_at_unique" UNIQUE("device_id","context_definition_id","at"),
	CONSTRAINT "device_context_source_check" CHECK ("device_context"."source" in ('device', 'user')),
	CONSTRAINT "device_context_one_value_check" CHECK ("device_context"."value_text" is null or "device_context"."value_number" is null)
);
--> statement-breakpoint
CREATE TABLE "template_context_keys" (
	"id" text PRIMARY KEY NOT NULL,
	"template_id" text NOT NULL,
	"context_definition_id" text NOT NULL,
	CONSTRAINT "template_context_keys_template_definition_unique" UNIQUE("template_id","context_definition_id")
);
--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_organization_id_number_unique";--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_target_qty_check";--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_rejected_qty_check";--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_ideal_per_hour_check";--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_ends_after_start_check";--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_counts_per_unit_positive_check";--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_created_by_user_id_fk";
--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_device_same_organization_fk";
--> statement-breakpoint
DROP INDEX "jobs_device_id_starts_at_idx";--> statement-breakpoint
DROP INDEX "jobs_organization_id_starts_at_idx";--> statement-breakpoint
ALTER TABLE "device_templates" ADD COLUMN "reject_metric_key" text;--> statement-breakpoint
ALTER TABLE "context_definitions" ADD CONSTRAINT "context_definitions_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_context" ADD CONSTRAINT "device_context_context_definition_id_context_definitions_id_fk" FOREIGN KEY ("context_definition_id") REFERENCES "public"."context_definitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_context" ADD CONSTRAINT "device_context_set_by_user_id_fk" FOREIGN KEY ("set_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_context" ADD CONSTRAINT "device_context_device_same_organization_fk" FOREIGN KEY ("organization_id","device_id") REFERENCES "public"."devices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_context_keys" ADD CONSTRAINT "template_context_keys_template_id_device_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."device_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_context_keys" ADD CONSTRAINT "template_context_keys_context_definition_id_context_definitions_id_fk" FOREIGN KEY ("context_definition_id") REFERENCES "public"."context_definitions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "context_definitions_builtin_key_unique" ON "context_definitions" USING btree ("key") WHERE "context_definitions"."organization_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "context_definitions_organization_key_unique" ON "context_definitions" USING btree ("organization_id","key") WHERE "context_definitions"."organization_id" is not null;--> statement-breakpoint
CREATE INDEX "device_context_device_at_idx" ON "device_context" USING btree ("device_id","at");--> statement-breakpoint
CREATE INDEX "template_context_keys_definition_idx" ON "template_context_keys" USING btree ("context_definition_id");--> statement-breakpoint
-- Built-in context keys. OEE reads target, ideal_rate and counts_per_unit by key.
INSERT INTO "context_definitions" ("id", "organization_id", "key", "label", "data_type") VALUES
  (gen_random_uuid()::text, NULL, 'operator', 'Operator', 'text'),
  (gen_random_uuid()::text, NULL, 'item', 'Item', 'text'),
  (gen_random_uuid()::text, NULL, 'grade', 'Grade', 'text'),
  (gen_random_uuid()::text, NULL, 'batch', 'Batch', 'text'),
  (gen_random_uuid()::text, NULL, 'target', 'Target', 'number'),
  (gen_random_uuid()::text, NULL, 'ideal_rate', 'Ideal units per hour', 'number'),
  (gen_random_uuid()::text, NULL, 'counts_per_unit', 'Counts per unit', 'number');
--> statement-breakpoint
-- Every template can use the built-in keys.
INSERT INTO "template_context_keys" ("id", "template_id", "context_definition_id")
SELECT gen_random_uuid()::text, t.id, d.id
FROM "device_templates" t CROSS JOIN "context_definitions" d
WHERE d.organization_id IS NULL;--> statement-breakpoint
-- The template's ideal rate and counts per unit become each device's starting context.
INSERT INTO "device_context" ("id", "organization_id", "device_id", "context_definition_id", "at", "value_number", "source")
SELECT gen_random_uuid()::text, dev.organization_id, dev.id, d.id, dev.created_at, x.n, 'user'
FROM "devices" dev
JOIN "template_versions" v ON v.id = dev.template_version_id
JOIN "device_templates" t ON t.id = v.template_id
CROSS JOIN LATERAL (VALUES ('ideal_rate', t.ideal_per_hour), ('counts_per_unit', NULLIF(t.counts_per_unit, 1))) x(key, n)
JOIN "context_definitions" d ON d.key = x.key AND d.organization_id IS NULL
WHERE x.n IS NOT NULL
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- Each job's values start at its start.
INSERT INTO "device_context" ("id", "organization_id", "device_id", "context_definition_id", "at", "value_text", "value_number", "source", "set_by")
SELECT gen_random_uuid()::text, j.organization_id, j.device_id, d.id, j.starts_at, x.t, x.n, 'user', j.created_by
FROM "jobs" j
CROSS JOIN LATERAL (VALUES
  ('operator', j.operator, NULL::float8),
  ('item', j.item, NULL),
  ('target', NULL, j.target_qty),
  ('ideal_rate', NULL, j.ideal_per_hour),
  ('counts_per_unit', NULL, j.counts_per_unit)
) x(key, t, n)
JOIN "context_definitions" d ON d.key = x.key AND d.organization_id IS NULL
WHERE x.t IS NOT NULL OR x.n IS NOT NULL
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- And end at its end: back to the template default, or cleared. A job starting at that moment wins.
INSERT INTO "device_context" ("id", "organization_id", "device_id", "context_definition_id", "at", "value_number", "source", "set_by")
SELECT gen_random_uuid()::text, j.organization_id, j.device_id, d.id, j.ends_at,
  CASE x.key WHEN 'ideal_rate' THEN t.ideal_per_hour WHEN 'counts_per_unit' THEN NULLIF(t.counts_per_unit, 1) END,
  'user', j.created_by
FROM "jobs" j
JOIN "devices" dev ON dev.id = j.device_id
JOIN "template_versions" v ON v.id = dev.template_version_id
JOIN "device_templates" t ON t.id = v.template_id
CROSS JOIN (VALUES ('operator'), ('item'), ('target'), ('ideal_rate'), ('counts_per_unit')) x(key)
JOIN "context_definitions" d ON d.key = x.key AND d.organization_id IS NULL
WHERE j.ends_at IS NOT NULL
ON CONFLICT DO NOTHING;
