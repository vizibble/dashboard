-- Dropping "id" also drops the old telemetry_pkey, so it must run before the new key is added.
ALTER TABLE "telemetry" DROP COLUMN "id";--> statement-breakpoint
DROP INDEX "telemetry_device_metric_timestamp_idx";--> statement-breakpoint
ALTER TABLE "telemetry" ADD CONSTRAINT "telemetry_pkey" PRIMARY KEY("device_id","metric_key","timestamp");
