ALTER TABLE "device_channels" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "device_channels" CASCADE;--> statement-breakpoint
DROP INDEX "devices_asset_id_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "devices_asset_id_unique" ON "devices" USING btree ("asset_id") WHERE "devices"."asset_id" is not null;