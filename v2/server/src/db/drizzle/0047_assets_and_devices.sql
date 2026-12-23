-- "Device" used to mean both the monitored thing and the hardware sending its data.
-- Split them: the monitored thing becomes an ASSET (machine, vehicle, room…), and DEVICE
-- is now only the hardware with a key. Every existing device becomes an asset with the
-- same id, plus one device holding its old key and pointing at it, so boards in the
-- field keep working without any change.

-- 1. Monitored things: devices → assets, device_templates → asset_templates.
ALTER TABLE "devices" RENAME TO "assets";--> statement-breakpoint
ALTER TABLE "device_templates" RENAME TO "asset_templates";--> statement-breakpoint
ALTER TABLE "assets" RENAME CONSTRAINT "devices_pkey" TO "assets_pkey";--> statement-breakpoint
ALTER TABLE "assets" RENAME CONSTRAINT "devices_organization_id_organization_id_fk" TO "assets_organization_id_organization_id_fk";--> statement-breakpoint
ALTER TABLE "assets" RENAME CONSTRAINT "devices_location_same_organization_fk" TO "assets_location_same_organization_fk";--> statement-breakpoint
ALTER TABLE "assets" RENAME CONSTRAINT "devices_template_version_same_organization_fk" TO "assets_template_version_same_organization_fk";--> statement-breakpoint
ALTER TABLE "assets" RENAME CONSTRAINT "devices_organization_id_id_unique" TO "assets_organization_id_id_unique";--> statement-breakpoint
ALTER TABLE "assets" RENAME CONSTRAINT "devices_active_has_location_check" TO "assets_active_has_location_check";--> statement-breakpoint
ALTER TABLE "assets" RENAME CONSTRAINT "devices_device_key_unique" TO "assets_device_key_unique";--> statement-breakpoint
ALTER INDEX "devices_template_version_id_idx" RENAME TO "assets_template_version_id_idx";--> statement-breakpoint
ALTER INDEX "devices_location_id_idx" RENAME TO "assets_location_id_idx";--> statement-breakpoint
ALTER TABLE "asset_templates" RENAME CONSTRAINT "device_templates_pkey" TO "asset_templates_pkey";--> statement-breakpoint
ALTER TABLE "asset_templates" RENAME CONSTRAINT "device_templates_organization_id_organization_id_fk" TO "asset_templates_organization_id_organization_id_fk";--> statement-breakpoint
ALTER TABLE "asset_templates" RENAME CONSTRAINT "device_templates_organization_id_id_unique" TO "asset_templates_organization_id_id_unique";--> statement-breakpoint

-- 2. Columns that point at the monitored thing.
ALTER TABLE "telemetry" RENAME COLUMN "device_id" TO "asset_id";--> statement-breakpoint
ALTER TABLE "telemetry" RENAME CONSTRAINT "telemetry_device_id_devices_id_fk" TO "telemetry_asset_id_assets_id_fk";--> statement-breakpoint
ALTER TABLE "dashboards" RENAME COLUMN "device_id" TO "asset_id";--> statement-breakpoint
ALTER TABLE "dashboards" RENAME CONSTRAINT "dashboards_device_same_organization_fk" TO "dashboards_asset_same_organization_fk";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" RENAME COLUMN "split_by_device" TO "split_by_asset";--> statement-breakpoint
ALTER TABLE "dashboard_widget_sources" RENAME COLUMN "device_id" TO "asset_id";--> statement-breakpoint
ALTER TABLE "dashboard_widget_sources" RENAME CONSTRAINT "dashboard_widget_sources_device_same_organization_fk" TO "dashboard_widget_sources_asset_same_organization_fk";--> statement-breakpoint
ALTER INDEX "dashboard_widget_sources_widget_device_unique" RENAME TO "dashboard_widget_sources_widget_asset_unique";--> statement-breakpoint
ALTER INDEX "dashboard_widget_sources_device_id_idx" RENAME TO "dashboard_widget_sources_asset_id_idx";--> statement-breakpoint
ALTER TABLE "email_report_blocks" RENAME COLUMN "split_by_device" TO "split_by_asset";--> statement-breakpoint
ALTER TABLE "email_report_blocks" RENAME COLUMN "show_devices" TO "show_assets";--> statement-breakpoint
ALTER TABLE "email_report_block_sources" RENAME COLUMN "device_id" TO "asset_id";--> statement-breakpoint
ALTER TABLE "email_report_block_sources" RENAME CONSTRAINT "email_report_block_sources_device_same_organization_fk" TO "email_report_block_sources_asset_same_organization_fk";--> statement-breakpoint
ALTER TABLE "alert_rule_sources" RENAME COLUMN "device_id" TO "asset_id";--> statement-breakpoint
ALTER TABLE "alert_rule_sources" RENAME CONSTRAINT "alert_rule_sources_device_same_organization_fk" TO "alert_rule_sources_asset_same_organization_fk";--> statement-breakpoint
ALTER TABLE "alert_states" RENAME COLUMN "device_id" TO "asset_id";--> statement-breakpoint
ALTER TABLE "alert_states" RENAME CONSTRAINT "alert_states_device_same_organization_fk" TO "alert_states_asset_same_organization_fk";--> statement-breakpoint
ALTER TABLE "alert_states" RENAME CONSTRAINT "alert_states_rule_id_device_id_pk" TO "alert_states_rule_id_asset_id_pk";--> statement-breakpoint
ALTER INDEX "alert_states_device_id_idx" RENAME TO "alert_states_asset_id_idx";--> statement-breakpoint
ALTER TABLE "alert_events" RENAME COLUMN "device_id" TO "asset_id";--> statement-breakpoint
ALTER TABLE "alert_events" RENAME COLUMN "device_name" TO "asset_name";--> statement-breakpoint
ALTER TABLE "alert_events" RENAME CONSTRAINT "alert_events_device_id_devices_id_fk" TO "alert_events_asset_id_assets_id_fk";--> statement-breakpoint
ALTER INDEX "alert_events_device_id_idx" RENAME TO "alert_events_asset_id_idx";--> statement-breakpoint

-- 3. Stored values that named the old concept.
ALTER TABLE "dashboards" DROP CONSTRAINT "dashboards_scope_check";--> statement-breakpoint
ALTER TABLE "dashboards" DROP CONSTRAINT "dashboards_scope_target_check";--> statement-breakpoint
UPDATE "dashboards" SET "scope" = 'asset' WHERE "scope" = 'device';--> statement-breakpoint
ALTER TABLE "dashboards" ADD CONSTRAINT "dashboards_scope_check" CHECK ("dashboards"."scope" in ('organisation', 'location', 'asset', 'template'));--> statement-breakpoint
ALTER TABLE "dashboards" ADD CONSTRAINT "dashboards_scope_target_check" CHECK (("dashboards"."scope" = 'organisation' and num_nonnulls("dashboards"."location_id", "dashboards"."asset_id", "dashboards"."template_id") = 0)
        or ("dashboards"."scope" = 'location' and "dashboards"."location_id" is not null and num_nonnulls("dashboards"."asset_id", "dashboards"."template_id") = 0)
        or ("dashboards"."scope" = 'asset' and "dashboards"."asset_id" is not null and num_nonnulls("dashboards"."location_id", "dashboards"."template_id") = 0)
        or ("dashboards"."scope" = 'template' and "dashboards"."template_id" is not null and num_nonnulls("dashboards"."location_id", "dashboards"."asset_id") = 0));--> statement-breakpoint
ALTER TABLE "email_report_blocks" DROP CONSTRAINT "email_report_blocks_type_check";--> statement-breakpoint
UPDATE "email_report_blocks" SET "type" = 'asset_status' WHERE "type" = 'device_status';--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_type_check" CHECK ("email_report_blocks"."type" in ('heading', 'text', 'image', 'kpi', 'chart', 'table', 'asset_status', 'button', 'divider', 'spacer'));--> statement-breakpoint

-- 4. Hardware: devices (key, default asset) and their channel map.
CREATE TABLE "devices" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"device_key" text NOT NULL,
	"asset_id" text,
	"last_seen_at" timestamp with time zone,
	"inputs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "devices_device_key_unique" UNIQUE("device_key"),
	CONSTRAINT "devices_organization_id_id_unique" UNIQUE("organization_id","id")
);--> statement-breakpoint
CREATE TABLE "device_channels" (
	"organization_id" text NOT NULL,
	"device_id" text NOT NULL,
	"channel" text NOT NULL,
	"asset_id" text NOT NULL,
	"metric_key" text NOT NULL,
	CONSTRAINT "device_channels_pkey" PRIMARY KEY("device_id","channel")
);--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_asset_same_organization_fk" FOREIGN KEY ("organization_id","asset_id") REFERENCES "public"."assets"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_channels" ADD CONSTRAINT "device_channels_device_same_organization_fk" FOREIGN KEY ("organization_id","device_id") REFERENCES "public"."devices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_channels" ADD CONSTRAINT "device_channels_asset_same_organization_fk" FOREIGN KEY ("organization_id","asset_id") REFERENCES "public"."assets"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "devices_asset_id_idx" ON "devices" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "device_channels_asset_id_idx" ON "device_channels" USING btree ("asset_id");--> statement-breakpoint

-- 5. Each live asset's key moves to a device of the same id and name that sends to it.
-- Deleted assets are skipped: their key was already replaced with a random one.
INSERT INTO "devices" ("id", "organization_id", "name", "device_key", "asset_id", "last_seen_at")
SELECT "id", "organization_id", "name", "device_key", "id", "last_seen_at"
FROM "assets"
WHERE "deleted_at" IS NULL;--> statement-breakpoint
ALTER TABLE "assets" DROP COLUMN "device_key";
