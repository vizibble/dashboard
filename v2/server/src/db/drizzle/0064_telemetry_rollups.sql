-- 15-minute rollups per device and parameter, kept up to date by TimescaleDB. Every timezone
-- offset is a whole number of quarter hours, so local chart buckets of 15 minutes or more are
-- made of whole rollup rows. Real-time mode adds readings newer than the last refresh.
-- WITH NO DATA so it can run inside the migration transaction; the policy fills it in.
CREATE MATERIALIZED VIEW "telemetry_15m"
WITH (timescaledb.continuous, timescaledb.materialized_only = false) AS
SELECT
  device_id,
  metric_key,
  time_bucket(INTERVAL '15 minutes', "timestamp") AS bucket,
  sum(value_numeric) AS sum_value,
  count(value_numeric) AS numeric_count,
  count(*) AS row_count,
  min(value_numeric) AS min_value,
  max(value_numeric) AS max_value
FROM "telemetry"
GROUP BY device_id, metric_key, bucket
WITH NO DATA;--> statement-breakpoint

CREATE INDEX "telemetry_15m_series_idx" ON "telemetry_15m" (device_id, metric_key, bucket);--> statement-breakpoint

-- No start offset: late readings from a device's offline backlog, however old, are folded in
-- on the next run (only changed ranges are recomputed).
SELECT add_continuous_aggregate_policy(
  'telemetry_15m',
  start_offset => NULL,
  end_offset => INTERVAL '15 minutes',
  schedule_interval => INTERVAL '5 minutes',
  if_not_exists => true
);
