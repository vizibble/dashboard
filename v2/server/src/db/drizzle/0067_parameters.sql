CREATE TABLE "parameters" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"kind" text NOT NULL,
	"unit" text,
	"symbol" text,
	"data_type" text NOT NULL,
	"is_counter" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "parameters_kind_check" CHECK ("parameters"."kind" in ('reading', 'context')),
	CONSTRAINT "parameters_data_type_check" CHECK ("parameters"."data_type" in ('number', 'integer', 'string', 'boolean')),
	CONSTRAINT "parameters_counter_numeric_check" CHECK (not "parameters"."is_counter" or ("parameters"."kind" = 'reading' and "parameters"."data_type" in ('number', 'integer'))),
	CONSTRAINT "parameters_context_type_check" CHECK ("parameters"."kind" <> 'context' or "parameters"."data_type" in ('number', 'string'))
);
--> statement-breakpoint
CREATE TABLE "template_parameters" (
	"id" text PRIMARY KEY NOT NULL,
	"template_id" text NOT NULL,
	"parameter_id" text NOT NULL,
	CONSTRAINT "template_parameters_template_parameter_unique" UNIQUE("template_id","parameter_id")
);
--> statement-breakpoint
ALTER TABLE "device_context" ADD COLUMN "parameter_id" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "template_id" text;--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_parameters" ADD CONSTRAINT "template_parameters_template_id_device_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."device_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_parameters" ADD CONSTRAINT "template_parameters_parameter_id_parameters_id_fk" FOREIGN KEY ("parameter_id") REFERENCES "public"."parameters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "parameters_builtin_key_unique" ON "parameters" USING btree ("key") WHERE "parameters"."organization_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "parameters_organization_key_unique" ON "parameters" USING btree ("organization_id","key") WHERE "parameters"."organization_id" is not null;--> statement-breakpoint
CREATE INDEX "template_parameters_parameter_idx" ON "template_parameters" USING btree ("parameter_id");--> statement-breakpoint
ALTER TABLE "device_context" ADD CONSTRAINT "device_context_parameter_id_parameters_id_fk" FOREIGN KEY ("parameter_id") REFERENCES "public"."parameters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_template_same_organization_fk" FOREIGN KEY ("organization_id","template_id") REFERENCES "public"."device_templates"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "devices_template_id_idx" ON "devices" USING btree ("template_id");--> statement-breakpoint
ALTER TABLE "device_context" ADD CONSTRAINT "device_context_device_parameter_at_unique" UNIQUE("device_id","parameter_id","at");