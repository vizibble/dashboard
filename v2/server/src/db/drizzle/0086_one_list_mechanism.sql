ALTER TABLE "parameters" ADD COLUMN "uses_list" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "parameter_options" ADD CONSTRAINT "parameter_options_organization_id_id_unique" UNIQUE("organization_id","id");--> statement-breakpoint
-- Operators and items are picked from a list, and so is every text detail that already has one.
UPDATE "parameters" p SET "uses_list" = true
WHERE p."kind" = 'context' AND p."data_type" = 'string'
  AND ((p."organization_id" IS NULL AND p."key" IN ('operator', 'item'))
    OR EXISTS (SELECT 1 FROM "parameter_options" o WHERE o."parameter_id" = p."id"));--> statement-breakpoint
INSERT INTO "parameters" ("id", "key", "label", "kind", "data_type", "uses_list") VALUES
  (gen_random_uuid()::text, 'stop_reason', 'Stop reason', 'context', 'string', true),
  (gen_random_uuid()::text, 'reject_reason', 'Reject reason', 'context', 'string', true);--> statement-breakpoint
-- Stop reasons keep their ids, so recorded stops still point at them.
INSERT INTO "parameter_options" ("id", "organization_id", "parameter_id", "name", "created_at")
SELECT r."id", r."organization_id", p."id", r."name", r."created_at"
FROM "stop_reasons" r JOIN "parameters" p ON p."key" = 'stop_reason' AND p."organization_id" IS NULL;--> statement-breakpoint
-- Reasons typed on past rejects become the list; one spelling per name.
INSERT INTO "parameter_options" ("id", "organization_id", "parameter_id", "name")
SELECT DISTINCT ON (j."organization_id", lower(r."reason")) gen_random_uuid()::text, j."organization_id", p."id", r."reason"
FROM "job_rejects" r JOIN "job_cards" j ON j."id" = r."job_card_id"
JOIN "parameters" p ON p."key" = 'reject_reason' AND p."organization_id" IS NULL
WHERE r."reason" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "device_stops" DROP CONSTRAINT "device_stops_reason_same_organization_fk";--> statement-breakpoint
ALTER TABLE "device_stops" ADD CONSTRAINT "device_stops_reason_same_organization_fk" FOREIGN KEY ("organization_id","reason_id") REFERENCES "public"."parameter_options"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
DROP TABLE "stop_reasons";--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_uses_list_check" CHECK (not "parameters"."uses_list" or ("parameters"."kind" = 'context' and "parameters"."data_type" = 'string'));
