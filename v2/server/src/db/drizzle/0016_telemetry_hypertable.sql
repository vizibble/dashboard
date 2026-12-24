-- Turns telemetry into a TimescaleDB hypertable where the extension is installed on the
-- server. Elsewhere (e.g. local Postgres without TimescaleDB) it is skipped with a notice and
-- telemetry stays a plain table; the natural primary key from 0015 serves queries either way.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'timescaledb') THEN
    RAISE NOTICE 'timescaledb is not available; telemetry stays a plain table';
    RETURN;
  END IF;

  CREATE EXTENSION IF NOT EXISTS timescaledb;

  -- 7-day chunks: queries prune to the chunks their time range touches. Existing rows move in.
  EXECUTE $sql$
    SELECT create_hypertable(
      'telemetry',
      by_range('timestamp', INTERVAL '7 days'),
      migrate_data => true,
      if_not_exists => true
    )
  $sql$;

  -- Chunks older than 7 days are compressed column-wise, grouped per device series.
  EXECUTE $sql$
    ALTER TABLE "telemetry" SET (
      timescaledb.compress,
      timescaledb.compress_segmentby = 'device_id, metric_key',
      timescaledb.compress_orderby = 'timestamp DESC'
    )
  $sql$;

  EXECUTE $sql$
    SELECT add_compression_policy('telemetry', INTERVAL '7 days', if_not_exists => true)
  $sql$;
END
$$;
