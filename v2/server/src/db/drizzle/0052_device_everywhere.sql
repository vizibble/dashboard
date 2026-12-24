-- One concept: a "device" is what is monitored and owns the key its hardware sends.
-- Folds the hardware devices table into assets, then renames asset -> device everywhere.

-- 1. Key moves onto the monitored entity.
ALTER TABLE "assets" ADD COLUMN "device_key" text;--> statement-breakpoint
UPDATE "assets" a SET "device_key" = d."device_key" FROM "devices" d WHERE d."asset_id" = a."id";--> statement-breakpoint
UPDATE "assets" SET "device_key" = encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex') WHERE "device_key" IS NULL;--> statement-breakpoint
ALTER TABLE "assets" ALTER COLUMN "device_key" SET NOT NULL;--> statement-breakpoint
DROP TABLE "devices";--> statement-breakpoint

-- 2. Tables.
ALTER TABLE "assets" RENAME TO "devices";--> statement-breakpoint
ALTER TABLE "asset_templates" RENAME TO "device_templates";--> statement-breakpoint
ALTER TABLE IF EXISTS "asset_events" RENAME TO "device_events";--> statement-breakpoint
ALTER TABLE "asset_stops" RENAME TO "device_stops";--> statement-breakpoint

-- 3. Columns, constraints and indexes whose names say "asset".
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.table_name, c.column_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.column_name LIKE '%asset%'
  LOOP
    EXECUTE format('ALTER TABLE %I RENAME COLUMN %I TO %I', r.table_name, r.column_name, replace(r.column_name, 'asset', 'device'));
  END LOOP;

  FOR r IN
    SELECT conrelid::regclass AS tbl, conname FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace AND conname LIKE '%asset%'
  LOOP
    EXECUTE format('ALTER TABLE %s RENAME CONSTRAINT %I TO %I', r.tbl, r.conname, replace(r.conname, 'asset', 'device'));
  END LOOP;

  FOR r IN
    SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE '%asset%'
  LOOP
    EXECUTE format('ALTER INDEX %I RENAME TO %I', r.indexname, replace(r.indexname, 'asset', 'device'));
  END LOOP;
END $$;--> statement-breakpoint

ALTER TABLE "devices" ADD CONSTRAINT "devices_device_key_unique" UNIQUE ("device_key");--> statement-breakpoint

-- 4. Stored values that say "asset".
ALTER TABLE "dashboards" DROP CONSTRAINT "dashboards_scope_check";--> statement-breakpoint
ALTER TABLE "dashboards" DROP CONSTRAINT "dashboards_scope_target_check";--> statement-breakpoint
UPDATE "dashboards" SET "scope" = 'device' WHERE "scope" = 'asset';--> statement-breakpoint
ALTER TABLE "dashboards" ADD CONSTRAINT "dashboards_scope_check" CHECK ("scope" in ('organisation', 'location', 'device', 'template'));--> statement-breakpoint
ALTER TABLE "dashboards" ADD CONSTRAINT "dashboards_scope_target_check" CHECK (
  ("scope" = 'organisation' and num_nonnulls("location_id", "device_id", "template_id") = 0)
  or ("scope" = 'location' and "location_id" is not null and num_nonnulls("device_id", "template_id") = 0)
  or ("scope" = 'device' and "device_id" is not null and num_nonnulls("location_id", "template_id") = 0)
  or ("scope" = 'template' and "template_id" is not null and num_nonnulls("location_id", "device_id") = 0)
);--> statement-breakpoint
ALTER TABLE "email_report_blocks" DROP CONSTRAINT "email_report_blocks_type_check";--> statement-breakpoint
UPDATE "email_report_blocks" SET "type" = 'device_status' WHERE "type" = 'asset_status';--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_type_check" CHECK ("type" in ('heading', 'text', 'image', 'kpi', 'chart', 'table', 'device_status', 'button', 'divider', 'spacer'));--> statement-breakpoint

-- 5. Telemetry type check reads the renamed tables.
CREATE OR REPLACE FUNCTION validate_telemetry_metric_type() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  metric_data_type text;
BEGIN
  SELECT md.data_type
  INTO metric_data_type
  FROM devices AS d
  INNER JOIN template_metrics AS tm
    ON tm.template_version_id = d.template_version_id
  INNER JOIN metric_definitions AS md
    ON md.id = tm.metric_definition_id
   AND md.key = NEW.metric_key
  WHERE d.id = NEW.device_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Telemetry metric is not defined by the device template'
      USING ERRCODE = '23514';
  END IF;

  IF metric_data_type IN ('number', 'integer') THEN
    IF NEW.value_numeric IS NULL
       OR NEW.value_text IS NOT NULL
       OR NEW.value_boolean IS NOT NULL THEN
      RAISE EXCEPTION 'Telemetry value does not match the numeric metric type'
        USING ERRCODE = '23514';
    END IF;
    IF metric_data_type = 'integer'
       AND NEW.value_numeric <> trunc(NEW.value_numeric) THEN
      RAISE EXCEPTION 'Integer metrics require integer values'
        USING ERRCODE = '23514';
    END IF;
  ELSIF metric_data_type = 'string' THEN
    IF NEW.value_text IS NULL
       OR NEW.value_numeric IS NOT NULL
       OR NEW.value_boolean IS NOT NULL THEN
      RAISE EXCEPTION 'Telemetry value does not match the string metric type'
        USING ERRCODE = '23514';
    END IF;
  ELSIF metric_data_type = 'boolean' THEN
    IF NEW.value_boolean IS NULL
       OR NEW.value_numeric IS NOT NULL
       OR NEW.value_text IS NOT NULL THEN
      RAISE EXCEPTION 'Telemetry value does not match the boolean metric type'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;--> statement-breakpoint

-- 6. Last value of each input, one row per input.
CREATE TABLE "device_inputs" (
  "organization_id" text NOT NULL,
  "device_id" text NOT NULL,
  "name" text NOT NULL,
  "value_numeric" double precision,
  "value_text" text,
  "value_boolean" boolean,
  "at" timestamp with time zone NOT NULL,
  "problem" text,
  CONSTRAINT "device_inputs_device_id_name_pk" PRIMARY KEY ("device_id", "name"),
  CONSTRAINT "device_inputs_one_value_check" CHECK (num_nonnulls("value_numeric", "value_text", "value_boolean") = 1),
  CONSTRAINT "device_inputs_device_same_organization_fk" FOREIGN KEY ("organization_id", "device_id")
    REFERENCES "devices" ("organization_id", "id") ON DELETE cascade
);
