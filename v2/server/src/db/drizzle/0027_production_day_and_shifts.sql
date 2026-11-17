CREATE TABLE "organisation_shifts" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	CONSTRAINT "organisation_shifts_organization_name_unique" UNIQUE("organization_id","name"),
	CONSTRAINT "organisation_shifts_not_empty_check" CHECK ("organisation_shifts"."start_time" <> "organisation_shifts"."end_time")
);
--> statement-breakpoint
ALTER TABLE "organisation_settings" ADD COLUMN "day_start" time DEFAULT '00:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "organisation_shifts" ADD CONSTRAINT "organisation_shifts_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;