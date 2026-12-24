-- TimescaleDB is required (time_bucket, first/last, compression). 0016 skipped it when the
-- extension was missing; this fails the migration instead and finishes the setup if skipped.
CREATE EXTENSION IF NOT EXISTS timescaledb;--> statement-breakpoint

SELECT create_hypertable('telemetry', by_range('timestamp', INTERVAL '7 days'), migrate_data => true, if_not_exists => true);--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM timescaledb_information.hypertables
    WHERE hypertable_name = 'telemetry' AND compression_enabled
  ) THEN
    ALTER TABLE "telemetry" SET (
      timescaledb.compress,
      timescaledb.compress_segmentby = 'device_id, metric_key',
      timescaledb.compress_orderby = 'timestamp DESC'
    );
  END IF;
END
$$;--> statement-breakpoint

SELECT add_compression_policy('telemetry', INTERVAL '7 days', if_not_exists => true);
