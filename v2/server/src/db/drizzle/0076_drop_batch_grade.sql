-- Batch and Grade are no longer built-in job details. One that already holds values is kept, so no history is lost.
DELETE FROM "template_parameters" WHERE "parameter_id" IN (
  SELECT p."id" FROM "parameters" p
  WHERE p."organization_id" IS NULL AND p."key" IN ('batch', 'grade')
    AND NOT EXISTS (SELECT 1 FROM "device_context" c WHERE c."parameter_id" = p."id")
);--> statement-breakpoint
DELETE FROM "parameters" p
WHERE p."organization_id" IS NULL AND p."key" IN ('batch', 'grade')
  AND NOT EXISTS (SELECT 1 FROM "device_context" c WHERE c."parameter_id" = p."id");
