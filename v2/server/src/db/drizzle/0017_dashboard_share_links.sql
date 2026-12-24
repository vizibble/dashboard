CREATE TABLE "dashboard_share_links" (
	"dashboard_id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"token" text NOT NULL,
	"created_by" text,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dashboard_share_links" ADD CONSTRAINT "dashboard_share_links_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboard_share_links" ADD CONSTRAINT "dashboard_share_links_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboard_share_links" ADD CONSTRAINT "dashboard_share_links_dashboard_same_organization_fk" FOREIGN KEY ("organization_id","dashboard_id") REFERENCES "public"."dashboards"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dashboard_share_links_token_idx" ON "dashboard_share_links" USING btree ("token");