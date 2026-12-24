CREATE TABLE "asset_stops" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"reason_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"note" text,
	"created_by" text,
	CONSTRAINT "asset_stops_ends_after_start_check" CHECK ("asset_stops"."ends_at" > "asset_stops"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"number" text NOT NULL,
	"item" text,
	"operator" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"target_qty" double precision,
	"unit" text,
	"counts_per_unit" double precision DEFAULT 1 NOT NULL,
	"ideal_per_hour" double precision,
	"rejected_qty" double precision DEFAULT 0 NOT NULL,
	"notes" text,
	"created_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_ends_after_start_check" CHECK ("jobs"."ends_at" is null or "jobs"."ends_at" > "jobs"."starts_at"),
	CONSTRAINT "jobs_counts_per_unit_positive_check" CHECK ("jobs"."counts_per_unit" > 0)
);
--> statement-breakpoint
CREATE TABLE "stop_reasons" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"planned" boolean DEFAULT false NOT NULL,
	CONSTRAINT "stop_reasons_organization_id_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "stop_reasons_organization_id_name_unique" UNIQUE("organization_id","name")
);
--> statement-breakpoint
ALTER TABLE "asset_templates" ADD COLUMN "run_metric_key" text;--> statement-breakpoint
ALTER TABLE "asset_templates" ADD COLUMN "run_rule" text;--> statement-breakpoint
ALTER TABLE "asset_templates" ADD COLUMN "run_threshold" double precision;--> statement-breakpoint
ALTER TABLE "asset_templates" ADD COLUMN "unit" text;--> statement-breakpoint
ALTER TABLE "asset_templates" ADD COLUMN "counts_per_unit" double precision DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "asset_templates" ADD COLUMN "ideal_per_hour" double precision;--> statement-breakpoint
ALTER TABLE "asset_stops" ADD CONSTRAINT "asset_stops_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_stops" ADD CONSTRAINT "asset_stops_asset_same_organization_fk" FOREIGN KEY ("organization_id","asset_id") REFERENCES "public"."assets"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_stops" ADD CONSTRAINT "asset_stops_reason_same_organization_fk" FOREIGN KEY ("organization_id","reason_id") REFERENCES "public"."stop_reasons"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_asset_same_organization_fk" FOREIGN KEY ("organization_id","asset_id") REFERENCES "public"."assets"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stop_reasons" ADD CONSTRAINT "stop_reasons_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_stops_asset_id_starts_at_idx" ON "asset_stops" USING btree ("asset_id","starts_at");--> statement-breakpoint
CREATE INDEX "jobs_asset_id_starts_at_idx" ON "jobs" USING btree ("asset_id","starts_at");--> statement-breakpoint
CREATE INDEX "jobs_organization_id_starts_at_idx" ON "jobs" USING btree ("organization_id","starts_at");--> statement-breakpoint
ALTER TABLE "asset_templates" ADD CONSTRAINT "asset_templates_run_rule_check" CHECK ("asset_templates"."run_rule" in ('changes', 'above'));