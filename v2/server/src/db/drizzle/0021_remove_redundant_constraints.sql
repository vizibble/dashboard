ALTER TABLE "dashboard_share_links" DROP CONSTRAINT "dashboard_share_links_organization_id_organization_id_fk";
--> statement-breakpoint
ALTER TABLE "devices" DROP CONSTRAINT "devices_template_version_id_template_versions_id_fk";
--> statement-breakpoint
ALTER TABLE "devices" DROP CONSTRAINT "devices_location_id_locations_id_fk";
--> statement-breakpoint
ALTER TABLE "template_versions" DROP CONSTRAINT "template_versions_template_id_device_templates_id_fk";
--> statement-breakpoint
DROP INDEX "devices_organization_id_idx";--> statement-breakpoint
DROP INDEX "device_templates_organization_id_idx";--> statement-breakpoint
DROP INDEX "locations_organization_id_idx";--> statement-breakpoint
DROP INDEX "template_metrics_template_version_id_idx";--> statement-breakpoint
DROP INDEX "template_versions_template_id_idx";