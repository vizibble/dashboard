-- Organisations made before lists came filled in: add the usual entries to those lists still empty.
INSERT INTO "parameter_options" ("id", "organization_id", "parameter_id", "name")
SELECT gen_random_uuid()::text, o."id", p."id", d."name"
FROM (VALUES
  ('stop_reason', 'Power cut'),
  ('stop_reason', 'Breakdown'),
  ('stop_reason', 'No material'),
  ('stop_reason', 'No operator'),
  ('stop_reason', 'Setup / changeover'),
  ('stop_reason', 'Quality issue'),
  ('stop_reason', 'Planned maintenance'),
  ('stop_reason', 'Other'),
  ('reject_reason', 'Damaged'),
  ('reject_reason', 'Wrong size'),
  ('reject_reason', 'Surface defect'),
  ('reject_reason', 'Material defect'),
  ('reject_reason', 'Setup piece'),
  ('reject_reason', 'Other')
) d("key", "name")
JOIN "parameters" p ON p."key" = d."key" AND p."organization_id" IS NULL
CROSS JOIN "organization" o
WHERE NOT EXISTS (
  SELECT 1 FROM "parameter_options" e WHERE e."organization_id" = o."id" AND e."parameter_id" = p."id"
);
