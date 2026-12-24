ALTER TABLE "device_context" DROP CONSTRAINT "device_context_device_definition_at_unique";--> statement-breakpoint
ALTER TABLE "device_context" DROP CONSTRAINT "device_context_context_definition_id_context_definitions_id_fk";--> statement-breakpoint
ALTER TABLE "devices" DROP CONSTRAINT "devices_template_version_same_organization_fk";--> statement-breakpoint
DROP INDEX "devices_template_version_id_idx";--> statement-breakpoint
ALTER TABLE "device_context" ALTER COLUMN "parameter_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "devices" ALTER COLUMN "template_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "device_context" DROP COLUMN "context_definition_id";--> statement-breakpoint
ALTER TABLE "devices" DROP COLUMN "template_version_id";--> statement-breakpoint
DROP TABLE "context_definitions" CASCADE;--> statement-breakpoint
DROP TABLE "metric_definitions" CASCADE;--> statement-breakpoint
DROP TABLE "template_context_keys" CASCADE;--> statement-breakpoint
DROP TABLE "template_metrics" CASCADE;--> statement-breakpoint
DROP TABLE "template_versions" CASCADE;
