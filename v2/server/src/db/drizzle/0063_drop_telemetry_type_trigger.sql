-- Ingestion already checks each reading against the device template before inserting, so the
-- per-row trigger (a three-table lookup per reading) only slowed ingestion down.
DROP TRIGGER IF EXISTS "telemetry_metric_type_check" ON "telemetry";--> statement-breakpoint
DROP FUNCTION IF EXISTS validate_telemetry_metric_type();
