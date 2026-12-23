ALTER TABLE "targets" DROP CONSTRAINT "data_sources_one_target_check";--> statement-breakpoint
ALTER TABLE "targets" DROP CONSTRAINT "data_sources_alert_rule_same_organization_fk";
--> statement-breakpoint
ALTER TABLE "targets" DROP CONSTRAINT "data_sources_widget_same_organization_fk";
--> statement-breakpoint
ALTER TABLE "targets" DROP CONSTRAINT "data_sources_device_same_organization_fk";
--> statement-breakpoint
ALTER TABLE "targets" DROP CONSTRAINT "data_sources_location_same_organization_fk";
--> statement-breakpoint
ALTER TABLE "targets" DROP CONSTRAINT "data_sources_template_same_organization_fk";
--> statement-breakpoint
DROP INDEX "member_organizationId_idx";--> statement-breakpoint
DROP INDEX "data_sources_owner_target_unique";--> statement-breakpoint
DROP INDEX "data_sources_alert_rule_idx";--> statement-breakpoint
DROP INDEX "data_sources_widget_idx";--> statement-breakpoint
DROP INDEX "data_sources_device_idx";--> statement-breakpoint
DROP INDEX "data_sources_location_idx";--> statement-breakpoint
DROP INDEX "data_sources_template_idx";--> statement-breakpoint
-- telemetry is a compressed hypertable with a rollup on value_numeric: both come off to change its type.
DROP MATERIALIZED VIEW "telemetry_15m";--> statement-breakpoint
SELECT remove_compression_policy('telemetry', if_exists => true);--> statement-breakpoint
SELECT decompress_chunk(chunk, if_compressed => true) FROM show_chunks('telemetry') AS chunk;--> statement-breakpoint
ALTER TABLE "telemetry" SET (timescaledb.compress = false);--> statement-breakpoint
ALTER TABLE "telemetry" ALTER COLUMN "value_numeric" SET DATA TYPE double precision;--> statement-breakpoint
ALTER TABLE "telemetry" SET (timescaledb.compress, timescaledb.compress_segmentby = 'device_id, metric_key', timescaledb.compress_orderby = 'timestamp DESC');--> statement-breakpoint
SELECT add_compression_policy('telemetry', INTERVAL '7 days');--> statement-breakpoint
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
);--> statement-breakpoint
ALTER TABLE "targets" ADD CONSTRAINT "targets_alert_rule_same_organization_fk" FOREIGN KEY ("organization_id","alert_rule_id") REFERENCES "public"."alert_rules"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "targets" ADD CONSTRAINT "targets_widget_same_organization_fk" FOREIGN KEY ("organization_id","widget_id") REFERENCES "public"."dashboard_widgets"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "targets" ADD CONSTRAINT "targets_device_same_organization_fk" FOREIGN KEY ("organization_id","device_id") REFERENCES "public"."devices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "targets" ADD CONSTRAINT "targets_location_same_organization_fk" FOREIGN KEY ("organization_id","location_id") REFERENCES "public"."locations"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "targets" ADD CONSTRAINT "targets_template_same_organization_fk" FOREIGN KEY ("organization_id","template_id") REFERENCES "public"."device_templates"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "device_context_parameter_idx" ON "device_context" USING btree ("parameter_id");--> statement-breakpoint
CREATE UNIQUE INDEX "devices_location_name_unique" ON "devices" USING btree ("organization_id","location_id",lower("name")) WHERE "devices"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "targets_owner_target_unique" ON "targets" USING btree (coalesce("alert_rule_id", "widget_id"),coalesce("device_id", "location_id", "template_id"));--> statement-breakpoint
CREATE INDEX "targets_alert_rule_idx" ON "targets" USING btree ("alert_rule_id");--> statement-breakpoint
CREATE INDEX "targets_widget_idx" ON "targets" USING btree ("widget_id");--> statement-breakpoint
CREATE INDEX "targets_device_idx" ON "targets" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "targets_location_idx" ON "targets" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "targets_template_idx" ON "targets" USING btree ("template_id");--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_organization_user_unique" UNIQUE("organization_id","user_id");--> statement-breakpoint
ALTER TABLE "targets" ADD CONSTRAINT "targets_one_target_check" CHECK (num_nonnulls("targets"."device_id", "targets"."location_id", "targets"."template_id") = 1);--> statement-breakpoint
-- A device runs one job at a time. Drizzle cannot express exclusion constraints.
ALTER TABLE "job_cards" ADD CONSTRAINT "job_cards_device_no_overlap" EXCLUDE USING gist ("device_id" WITH =, tstzrange("started_at", "ended_at") WITH &&);
