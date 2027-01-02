CREATE TABLE "jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"device_id" text NOT NULL,
	"planned_start" timestamp with time zone,
	"planned_end" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_planned_range_check" CHECK ("jobs"."planned_end" is null or "jobs"."planned_end" > "jobs"."planned_start")
);
--> statement-breakpoint
CREATE TABLE "job_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"job_id" text NOT NULL,
	"device_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_runs_ends_after_start_check" CHECK ("job_runs"."ended_at" is null or "job_runs"."ended_at" > "job_runs"."started_at")
);
--> statement-breakpoint
ALTER TABLE "entry_values" DROP CONSTRAINT "entry_values_one_entry_check";--> statement-breakpoint
ALTER TABLE "entry_values" ADD COLUMN "job_id" text;--> statement-breakpoint
ALTER TABLE "job_rejects" ADD COLUMN "job_run_id" text;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_device_same_organization_fk" FOREIGN KEY ("organization_id","device_id") REFERENCES "public"."devices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_runs" ADD CONSTRAINT "job_runs_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_runs" ADD CONSTRAINT "job_runs_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_runs" ADD CONSTRAINT "job_runs_device_same_organization_fk" FOREIGN KEY ("organization_id","device_id") REFERENCES "public"."devices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jobs_organization_open_idx" ON "jobs" USING btree ("organization_id") WHERE "jobs"."closed_at" is null;--> statement-breakpoint
CREATE INDEX "jobs_organization_planned_idx" ON "jobs" USING btree ("organization_id","planned_start");--> statement-breakpoint
CREATE INDEX "jobs_device_idx" ON "jobs" USING btree ("device_id");--> statement-breakpoint
CREATE UNIQUE INDEX "job_runs_device_open_unique" ON "job_runs" USING btree ("device_id") WHERE "job_runs"."ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "job_runs_device_started_unique" ON "job_runs" USING btree ("device_id","started_at");--> statement-breakpoint
CREATE INDEX "job_runs_job_idx" ON "job_runs" USING btree ("job_id","started_at");--> statement-breakpoint
CREATE INDEX "job_runs_organization_started_idx" ON "job_runs" USING btree ("organization_id","started_at");--> statement-breakpoint
ALTER TABLE "entry_values" ADD CONSTRAINT "entry_values_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_rejects" ADD CONSTRAINT "job_rejects_job_run_id_job_runs_id_fk" FOREIGN KEY ("job_run_id") REFERENCES "public"."job_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_rejects_job_run_idx" ON "job_rejects" USING btree ("job_run_id");--> statement-breakpoint
ALTER TABLE "entry_values" ADD CONSTRAINT "entry_values_job_parameter_unique" UNIQUE("job_id","parameter_id");--> statement-breakpoint
ALTER TABLE "entry_values" ADD CONSTRAINT "entry_values_one_entry_check" CHECK (num_nonnulls("entry_values"."stop_id", "entry_values"."reject_id", "entry_values"."job_id") = 1);--> statement-breakpoint
-- A device runs one job at a time. Drizzle cannot express exclusion constraints.
ALTER TABLE "job_runs" ADD CONSTRAINT "job_runs_device_no_overlap" EXCLUDE USING gist ("device_id" WITH =, tstzrange("started_at", "ended_at") WITH &&);--> statement-breakpoint
-- Every card was one stretch of work, so it becomes a job with one run.
INSERT INTO "jobs" ("id", "organization_id", "device_id", "closed_at", "created_by", "created_at")
SELECT "id", "organization_id", "device_id", CASE WHEN "status" = 'ended' THEN "ended_at" END, "created_by", "created_at" FROM "job_cards";--> statement-breakpoint
INSERT INTO "job_runs" ("id", "organization_id", "job_id", "device_id", "started_at", "ended_at", "created_by", "created_at")
SELECT "id", "organization_id", "id", "device_id", "started_at", "ended_at", "created_by", "created_at" FROM "job_cards";--> statement-breakpoint
UPDATE "job_rejects" SET "job_run_id" = "job_card_id";
