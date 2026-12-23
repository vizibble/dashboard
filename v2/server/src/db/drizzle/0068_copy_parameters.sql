-- Readings and context keys become one parameter catalogue; ids are kept.
INSERT INTO "parameters" ("id", "organization_id", "key", "label", "kind", "unit", "symbol", "data_type", "is_counter", "created_at")
SELECT id, organization_id, key, label, 'reading', unit, symbol, data_type, is_counter, created_at FROM "metric_definitions";--> statement-breakpoint
INSERT INTO "parameters" ("id", "organization_id", "key", "label", "kind", "data_type", "created_at")
SELECT id, organization_id, key, label, 'context', CASE data_type WHEN 'text' THEN 'string' ELSE 'number' END, created_at
FROM "context_definitions";--> statement-breakpoint
-- A template's parameters: its newest version's readings plus its context keys.
INSERT INTO "template_parameters" ("id", "template_id", "parameter_id")
SELECT gen_random_uuid()::text, tv.template_id, tm.metric_definition_id
FROM "template_metrics" tm
JOIN "template_versions" tv ON tv.id = tm.template_version_id
WHERE tv.version = (SELECT max(v.version) FROM "template_versions" v WHERE v.template_id = tv.template_id)
UNION ALL
SELECT gen_random_uuid()::text, template_id, context_definition_id FROM "template_context_keys";--> statement-breakpoint
UPDATE "devices" d SET "template_id" = tv.template_id FROM "template_versions" tv WHERE tv.id = d.template_version_id;--> statement-breakpoint
UPDATE "device_context" SET "parameter_id" = "context_definition_id";
