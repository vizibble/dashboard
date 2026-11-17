CREATE TABLE "email_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"subject" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"frequency" text NOT NULL,
	"send_time" time NOT NULL,
	"timezone" text NOT NULL,
	"day_of_month" integer,
	"period" text NOT NULL,
	"brand_color" text DEFAULT '#3fafd5' NOT NULL,
	"logo_url" text,
	"header_title" text,
	"footer_text" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_reports_organization_id_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "email_reports_frequency_check" CHECK ("email_reports"."frequency" in ('daily', 'weekly', 'monthly')),
	CONSTRAINT "email_reports_period_check" CHECK ("email_reports"."period" in ('yesterday', 'last_7_days', 'previous_week', 'last_30_days', 'previous_month', 'month_to_date')),
	CONSTRAINT "email_reports_day_of_month_check" CHECK (("email_reports"."frequency" = 'monthly') = ("email_reports"."day_of_month" is not null)
        and ("email_reports"."day_of_month" is null or "email_reports"."day_of_month" between 1 and 28))
);
--> statement-breakpoint
CREATE TABLE "email_report_blocks" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"report_id" text NOT NULL,
	"position" integer NOT NULL,
	"type" text NOT NULL,
	"text" text,
	"html" text,
	"level" integer,
	"align" text,
	"title" text,
	"chart_type" text,
	"metric_key" text,
	"aggregation" text,
	"bucket_size" text,
	"split_by_device" boolean,
	"color" text,
	"show_data_table" boolean,
	"show_devices" boolean,
	"decimals" integer,
	"image_url" text,
	"alt" text,
	"link_url" text,
	"width" integer,
	"height" integer,
	CONSTRAINT "email_report_blocks_organization_id_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "email_report_blocks_report_position_unique" UNIQUE("report_id","position"),
	CONSTRAINT "email_report_blocks_type_check" CHECK ("email_report_blocks"."type" in ('heading', 'text', 'kpi', 'chart', 'table', 'device_status', 'image', 'button', 'divider', 'spacer'))
);
--> statement-breakpoint
CREATE TABLE "email_report_block_metrics" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"block_id" text NOT NULL,
	"position" integer NOT NULL,
	"label" text,
	"metric_key" text NOT NULL,
	"aggregation" text NOT NULL,
	"decimals" integer,
	"compare_previous" boolean DEFAULT true NOT NULL,
	CONSTRAINT "email_report_block_metrics_block_position_unique" UNIQUE("block_id","position"),
	CONSTRAINT "email_report_block_metrics_aggregation_check" CHECK ("email_report_block_metrics"."aggregation" in ('latest', 'avg', 'min', 'max', 'sum', 'count'))
);
--> statement-breakpoint
CREATE TABLE "email_report_block_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"block_id" text NOT NULL,
	"device_id" text,
	"location_id" text,
	"template_id" text,
	"include_child_locations" boolean DEFAULT true NOT NULL,
	CONSTRAINT "email_report_block_sources_one_target_check" CHECK (num_nonnulls("email_report_block_sources"."device_id", "email_report_block_sources"."location_id", "email_report_block_sources"."template_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "email_report_recipients" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"report_id" text NOT NULL,
	"email" text NOT NULL,
	"kind" text DEFAULT 'to' NOT NULL,
	CONSTRAINT "email_report_recipients_report_email_unique" UNIQUE("report_id","email"),
	CONSTRAINT "email_report_recipients_kind_check" CHECK ("email_report_recipients"."kind" in ('to', 'cc', 'bcc'))
);
--> statement-breakpoint
CREATE TABLE "email_report_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"report_id" text NOT NULL,
	"job_id" text,
	"trigger" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"period_from" timestamp with time zone,
	"period_to" timestamp with time zone,
	"recipient_count" integer DEFAULT 0 NOT NULL,
	"error" text,
	"requested_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "email_report_runs_trigger_check" CHECK ("email_report_runs"."trigger" in ('scheduled', 'manual', 'test')),
	CONSTRAINT "email_report_runs_status_check" CHECK ("email_report_runs"."status" in ('queued', 'rendering', 'sending', 'sent', 'failed', 'skipped'))
);
--> statement-breakpoint
CREATE TABLE "email_report_weekdays" (
	"organization_id" text NOT NULL,
	"report_id" text NOT NULL,
	"weekday" integer NOT NULL,
	CONSTRAINT "email_report_weekdays_report_id_weekday_pk" PRIMARY KEY("report_id","weekday"),
	CONSTRAINT "email_report_weekdays_weekday_check" CHECK ("email_report_weekdays"."weekday" between 0 and 6)
);
--> statement-breakpoint
ALTER TABLE "email_reports" ADD CONSTRAINT "email_reports_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_reports" ADD CONSTRAINT "email_reports_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_report_same_organization_fk" FOREIGN KEY ("organization_id","report_id") REFERENCES "public"."email_reports"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_report_block_metrics" ADD CONSTRAINT "email_report_block_metrics_block_same_organization_fk" FOREIGN KEY ("organization_id","block_id") REFERENCES "public"."email_report_blocks"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_report_block_sources" ADD CONSTRAINT "email_report_block_sources_block_same_organization_fk" FOREIGN KEY ("organization_id","block_id") REFERENCES "public"."email_report_blocks"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_report_block_sources" ADD CONSTRAINT "email_report_block_sources_device_same_organization_fk" FOREIGN KEY ("organization_id","device_id") REFERENCES "public"."devices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_report_block_sources" ADD CONSTRAINT "email_report_block_sources_location_same_organization_fk" FOREIGN KEY ("organization_id","location_id") REFERENCES "public"."locations"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_report_block_sources" ADD CONSTRAINT "email_report_block_sources_template_same_organization_fk" FOREIGN KEY ("organization_id","template_id") REFERENCES "public"."device_templates"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_report_recipients" ADD CONSTRAINT "email_report_recipients_report_same_organization_fk" FOREIGN KEY ("organization_id","report_id") REFERENCES "public"."email_reports"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_report_runs" ADD CONSTRAINT "email_report_runs_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_report_runs" ADD CONSTRAINT "email_report_runs_report_same_organization_fk" FOREIGN KEY ("organization_id","report_id") REFERENCES "public"."email_reports"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_report_weekdays" ADD CONSTRAINT "email_report_weekdays_report_same_organization_fk" FOREIGN KEY ("organization_id","report_id") REFERENCES "public"."email_reports"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_reports_organization_idx" ON "email_reports" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "email_report_block_sources_block_idx" ON "email_report_block_sources" USING btree ("block_id");--> statement-breakpoint
CREATE UNIQUE INDEX "email_report_runs_job_id_unique" ON "email_report_runs" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "email_report_runs_report_created_idx" ON "email_report_runs" USING btree ("report_id","created_at");