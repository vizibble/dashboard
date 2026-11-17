CREATE TABLE "organisation_report_logos" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organisation_report_logos_content_type_check" CHECK ("organisation_report_logos"."content_type" in ('image/png', 'image/jpeg'))
);
--> statement-breakpoint
ALTER TABLE "email_reports" ADD COLUMN "email_title" text;--> statement-breakpoint
ALTER TABLE "email_reports" ADD COLUMN "preview_text" text;--> statement-breakpoint
ALTER TABLE "email_reports" ADD COLUMN "sender_name" text;--> statement-breakpoint
ALTER TABLE "email_reports" ADD COLUMN "show_logo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organisation_report_logos" ADD CONSTRAINT "organisation_report_logos_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;