CREATE TABLE "parameter_options" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"parameter_id" text NOT NULL,
	"name" text NOT NULL,
	"ideal_rate" double precision,
	"counts_per_unit" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "parameter_options_rates_check" CHECK ("parameter_options"."ideal_rate" > 0 and "parameter_options"."counts_per_unit" > 0)
);
--> statement-breakpoint
ALTER TABLE "parameter_options" ADD CONSTRAINT "parameter_options_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parameter_options" ADD CONSTRAINT "parameter_options_parameter_id_parameters_id_fk" FOREIGN KEY ("parameter_id") REFERENCES "public"."parameters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "parameter_options_name_unique" ON "parameter_options" USING btree ("organization_id","parameter_id",lower("name"));