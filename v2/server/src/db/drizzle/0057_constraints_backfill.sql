-- Make existing rows satisfy the constraints added in 0058, then add what drizzle cannot express.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint

-- Duplicate job numbers per organisation: suffix the later ones.
UPDATE "jobs" j SET "number" = j."number" || '-' || d.rn
FROM (SELECT id, row_number() OVER (PARTITION BY organization_id, number ORDER BY starts_at, id) AS rn FROM "jobs") d
WHERE d.id = j.id AND d.rn > 1;--> statement-breakpoint

-- Overlapping jobs per device: end the earlier job where the next one starts.
UPDATE "jobs" j SET "ends_at" = n.next_start
FROM (SELECT id, starts_at, ends_at, lead(starts_at) OVER (PARTITION BY device_id ORDER BY starts_at, id) AS next_start FROM "jobs") n
WHERE n.id = j.id AND n.next_start > n.starts_at AND n.next_start < coalesce(n.ends_at, 'infinity');--> statement-breakpoint

-- Overlapping stops per device: same.
UPDATE "device_stops" s SET "ends_at" = n.next_start
FROM (SELECT id, starts_at, ends_at, lead(starts_at) OVER (PARTITION BY device_id ORDER BY starts_at, id) AS next_start FROM "device_stops") n
WHERE n.id = s.id AND n.next_start > n.starts_at AND n.next_start < n.ends_at;--> statement-breakpoint

-- Duplicate names: suffix the later ones.
UPDATE "device_templates" t SET "name" = t."name" || ' (' || d.rn || ')'
FROM (SELECT id, row_number() OVER (PARTITION BY organization_id, name ORDER BY id) AS rn FROM "device_templates" WHERE deleted_at IS NULL) d
WHERE d.id = t.id AND d.rn > 1;--> statement-breakpoint
UPDATE "locations" l SET "name" = l."name" || ' (' || d.rn || ')'
FROM (SELECT id, row_number() OVER (PARTITION BY organization_id, parent_id, name ORDER BY id) AS rn FROM "locations") d
WHERE d.id = l.id AND d.rn > 1;--> statement-breakpoint

-- Run rules: make every template consistent.
UPDATE "device_templates" SET "run_threshold" = NULL WHERE "run_rule" = 'changes';--> statement-breakpoint
UPDATE "device_templates" SET "run_metric_key" = NULL, "run_rule" = NULL, "run_threshold" = NULL
WHERE "run_metric_key" IS NULL OR "run_rule" IS NULL OR ("run_rule" = 'above' AND "run_threshold" IS NULL);--> statement-breakpoint
UPDATE "device_templates" SET "counts_per_unit" = 1 WHERE "counts_per_unit" <= 0;--> statement-breakpoint
UPDATE "device_templates" SET "ideal_per_hour" = NULL WHERE "ideal_per_hour" <= 0;--> statement-breakpoint

-- Job quantities.
UPDATE "jobs" SET "target_qty" = NULL WHERE "target_qty" <= 0;--> statement-breakpoint
UPDATE "jobs" SET "ideal_per_hour" = NULL WHERE "ideal_per_hour" <= 0;--> statement-breakpoint
UPDATE "jobs" SET "rejected_qty" = 0 WHERE "rejected_qty" < 0;--> statement-breakpoint

-- Widget gauge bounds and metric order.
UPDATE "dashboard_widgets" SET "min_value" = NULL, "max_value" = NULL WHERE "min_value" >= "max_value";--> statement-breakpoint
UPDATE "dashboard_widget_metrics" m SET "sort_order" = d.rn
FROM (SELECT id, row_number() OVER (PARTITION BY widget_id ORDER BY sort_order, alias) AS rn FROM "dashboard_widget_metrics") d
WHERE d.id = m.id;--> statement-breakpoint

-- WhatsApp identities pointing at deleted grants or organisations.
DELETE FROM "ai_whatsapp_identities" WHERE "grant_id" NOT IN (SELECT id FROM "integration_grants");--> statement-breakpoint
UPDATE "ai_whatsapp_identities" SET "default_organisation_id" = NULL WHERE "default_organisation_id" NOT IN (SELECT id FROM "organization");--> statement-breakpoint
UPDATE "ai_whatsapp_identities" SET "active_organisation_id" = NULL WHERE "active_organisation_id" NOT IN (SELECT id FROM "organization");--> statement-breakpoint

-- One job and one stop at a time per device. Adjacent windows are allowed ([start, end)).
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_device_no_overlap"
  EXCLUDE USING gist ("device_id" WITH =, tstzrange("starts_at", coalesce("ends_at", 'infinity')) WITH &&);--> statement-breakpoint
ALTER TABLE "device_stops" ADD CONSTRAINT "device_stops_device_no_overlap"
  EXCLUDE USING gist ("device_id" WITH =, tstzrange("starts_at", "ends_at") WITH &&);--> statement-breakpoint

-- email_report_runs.job_id is the BullMQ job: say so.
ALTER TABLE "email_report_runs" RENAME COLUMN "job_id" TO "queue_job_id";--> statement-breakpoint
ALTER INDEX "email_report_runs_job_id_unique" RENAME TO "email_report_runs_queue_job_id_unique";
