CREATE TABLE "dashboard_widget_metrics" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"widget_id" text NOT NULL,
	"alias" text NOT NULL,
	"metric_key" text NOT NULL,
	"aggregation" text NOT NULL,
	"label" text,
	"multiplier" double precision,
	"offset" double precision,
	"sort_order" integer NOT NULL,
	CONSTRAINT "dashboard_widget_metrics_widget_alias_unique" UNIQUE("widget_id","alias"),
	CONSTRAINT "dashboard_widget_metrics_aggregation_check" CHECK ("dashboard_widget_metrics"."aggregation" in ('latest', 'raw', 'avg', 'min', 'max', 'sum', 'count')),
	CONSTRAINT "dashboard_widget_metrics_alias_check" CHECK ("dashboard_widget_metrics"."alias" ~ '^[A-Z][0-9]?$')
);
--> statement-breakpoint
ALTER TABLE "dashboard_widget_metrics" ADD CONSTRAINT "dashboard_widget_metrics_widget_same_organization_fk" FOREIGN KEY ("organization_id","widget_id") REFERENCES "public"."dashboard_widgets"("organization_id","id") ON DELETE cascade ON UPDATE no action;