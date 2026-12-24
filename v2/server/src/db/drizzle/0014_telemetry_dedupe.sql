-- Readings become keyed by (device_id, metric_key, timestamp). Keep one row per key
-- (the highest id, arbitrary but deterministic) so the new primary key can be added.
DELETE FROM "telemetry" AS a
USING "telemetry" AS b
WHERE a.device_id = b.device_id
  AND a.metric_key = b.metric_key
  AND a.timestamp = b.timestamp
  AND a.id < b.id;
