-- Built-in "Rejected" key: rejects of a job, set on its job card; OEE quality reads it.
INSERT INTO "context_definitions" ("id", "organization_id", "key", "label", "data_type")
VALUES (gen_random_uuid()::text, NULL, 'rejected', 'Rejected', 'number')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "template_context_keys" ("id", "template_id", "context_definition_id")
SELECT gen_random_uuid()::text, t.id, d.id
FROM "device_templates" t
CROSS JOIN "context_definitions" d
WHERE d.organization_id IS NULL AND d.key = 'rejected'
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- Earlier jobs (moved into context) become job cards: from each operator set by a person
-- until the next operator change on that device.
INSERT INTO "job_cards" ("id", "organization_id", "device_id", "started_at", "ended_at", "created_by")
SELECT gen_random_uuid()::text, c.organization_id, c.device_id, c.at,
  (SELECT min(n.at) FROM "device_context" n
    WHERE n.device_id = c.device_id AND n.context_definition_id = c.context_definition_id AND n.at > c.at),
  c.set_by
FROM "device_context" c
JOIN "context_definitions" d ON d.id = c.context_definition_id
WHERE d.organization_id IS NULL AND d.key = 'operator' AND c.source = 'user' AND c.value_text IS NOT NULL
ON CONFLICT DO NOTHING;
