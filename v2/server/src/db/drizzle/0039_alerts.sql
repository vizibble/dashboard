CREATE TABLE "alert_events" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"device_id" text,
	"device_name" text NOT NULL,
	"kind" text NOT NULL,
	"value" numeric(30, 10),
	"threshold" numeric(30, 10) NOT NULL,
	"period_from" timestamp with time zone,
	"period_to" timestamp with time zone,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"notified_at" timestamp with time zone,
	CONSTRAINT "alert_events_kind_check" CHECK ("alert_events"."kind" in ('triggered', 'resolved')),
	CONSTRAINT "alert_events_period_order_check" CHECK ("alert_events"."period_from" is null or "alert_events"."period_to" is null or "alert_events"."period_from" < "alert_events"."period_to")
);
--> statement-breakpoint
CREATE TABLE "alert_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"severity" text DEFAULT 'warning' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"metric_key" text NOT NULL,
	"calculation" text DEFAULT 'latest' NOT NULL,
	"operator" text NOT NULL,
	"threshold" numeric(30, 10) NOT NULL,
	"frequency" text NOT NULL,
	"notify_on_resolve" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alert_rules_organization_id_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "alert_rules_severity_check" CHECK ("alert_rules"."severity" in ('warning', 'critical')),
	CONSTRAINT "alert_rules_frequency_check" CHECK ("alert_rules"."frequency" in ('instant', 'hourly', 'daily', 'weekly')),
	CONSTRAINT "alert_rules_calculation_check" CHECK ("alert_rules"."calculation" in ('latest', 'avg', 'min', 'max', 'sum', 'count')),
	CONSTRAINT "alert_rules_operator_check" CHECK ("alert_rules"."operator" in ('above', 'at_or_above', 'below', 'at_or_below')),
	CONSTRAINT "alert_rules_instant_latest_check" CHECK ("alert_rules"."frequency" <> 'instant' or "alert_rules"."calculation" = 'latest')
);
--> statement-breakpoint
CREATE TABLE "alert_rule_recipients" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"email" text NOT NULL,
	CONSTRAINT "alert_rule_recipients_rule_email_unique" UNIQUE("rule_id","email")
);
--> statement-breakpoint
CREATE TABLE "alert_rule_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"device_id" text,
	"location_id" text,
	"template_id" text,
	"include_child_locations" boolean DEFAULT true NOT NULL,
	CONSTRAINT "alert_rule_sources_one_target_check" CHECK (num_nonnulls("alert_rule_sources"."device_id", "alert_rule_sources"."location_id", "alert_rule_sources"."template_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "alert_states" (
	"organization_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"device_id" text NOT NULL,
	"status" text NOT NULL,
	"value" numeric(30, 10),
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alert_states_rule_id_device_id_pk" PRIMARY KEY("rule_id","device_id"),
	CONSTRAINT "alert_states_status_check" CHECK ("alert_states"."status" in ('ok', 'firing'))
);
--> statement-breakpoint
ALTER TABLE "alert_events" ADD CONSTRAINT "alert_events_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_events" ADD CONSTRAINT "alert_events_rule_same_organization_fk" FOREIGN KEY ("organization_id","rule_id") REFERENCES "public"."alert_rules"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_rule_recipients" ADD CONSTRAINT "alert_rule_recipients_rule_same_organization_fk" FOREIGN KEY ("organization_id","rule_id") REFERENCES "public"."alert_rules"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_rule_sources" ADD CONSTRAINT "alert_rule_sources_rule_same_organization_fk" FOREIGN KEY ("organization_id","rule_id") REFERENCES "public"."alert_rules"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_rule_sources" ADD CONSTRAINT "alert_rule_sources_device_same_organization_fk" FOREIGN KEY ("organization_id","device_id") REFERENCES "public"."devices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_rule_sources" ADD CONSTRAINT "alert_rule_sources_location_same_organization_fk" FOREIGN KEY ("organization_id","location_id") REFERENCES "public"."locations"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_rule_sources" ADD CONSTRAINT "alert_rule_sources_template_same_organization_fk" FOREIGN KEY ("organization_id","template_id") REFERENCES "public"."device_templates"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_states" ADD CONSTRAINT "alert_states_rule_same_organization_fk" FOREIGN KEY ("organization_id","rule_id") REFERENCES "public"."alert_rules"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_states" ADD CONSTRAINT "alert_states_device_same_organization_fk" FOREIGN KEY ("organization_id","device_id") REFERENCES "public"."devices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alert_events_rule_occurred_idx" ON "alert_events" USING btree ("rule_id","occurred_at");--> statement-breakpoint
CREATE INDEX "alert_events_pending_idx" ON "alert_events" USING btree ("rule_id") WHERE "alert_events"."notified_at" is null;--> statement-breakpoint
CREATE INDEX "alert_rules_organization_frequency_idx" ON "alert_rules" USING btree ("organization_id","frequency");--> statement-breakpoint
CREATE INDEX "alert_rule_sources_rule_idx" ON "alert_rule_sources" USING btree ("rule_id");