ALTER TABLE "devices" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "device_stops" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "device_templates" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "locations" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "stop_reasons" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_whatsapp_identities" ADD CONSTRAINT "ai_whatsapp_identities_grant_id_integration_grants_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."integration_grants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_whatsapp_identities" ADD CONSTRAINT "ai_whatsapp_identities_default_organisation_id_organization_id_fk" FOREIGN KEY ("default_organisation_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_whatsapp_identities" ADD CONSTRAINT "ai_whatsapp_identities_active_organisation_id_organization_id_fk" FOREIGN KEY ("active_organisation_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "alert_rule_sources_rule_device_unique" ON "alert_rule_sources" USING btree ("rule_id","device_id") WHERE "alert_rule_sources"."device_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "alert_rule_sources_rule_location_unique" ON "alert_rule_sources" USING btree ("rule_id","location_id") WHERE "alert_rule_sources"."location_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "alert_rule_sources_rule_template_unique" ON "alert_rule_sources" USING btree ("rule_id","template_id") WHERE "alert_rule_sources"."template_id" is not null;--> statement-breakpoint
CREATE INDEX "alert_rule_sources_device_id_idx" ON "alert_rule_sources" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "alert_rule_sources_location_id_idx" ON "alert_rule_sources" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "alert_rule_sources_template_id_idx" ON "alert_rule_sources" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "dashboard_widget_sources_widget_id_idx" ON "dashboard_widget_sources" USING btree ("widget_id");--> statement-breakpoint
CREATE INDEX "device_stops_organization_reason_idx" ON "device_stops" USING btree ("organization_id","reason_id");--> statement-breakpoint
CREATE UNIQUE INDEX "device_templates_organization_name_unique" ON "device_templates" USING btree ("organization_id","name") WHERE "device_templates"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "email_report_block_sources_block_device_unique" ON "email_report_block_sources" USING btree ("block_id","device_id") WHERE "email_report_block_sources"."device_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "email_report_block_sources_block_location_unique" ON "email_report_block_sources" USING btree ("block_id","location_id") WHERE "email_report_block_sources"."location_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "email_report_block_sources_block_template_unique" ON "email_report_block_sources" USING btree ("block_id","template_id") WHERE "email_report_block_sources"."template_id" is not null;--> statement-breakpoint
CREATE INDEX "email_report_block_sources_device_id_idx" ON "email_report_block_sources" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "email_report_block_sources_location_id_idx" ON "email_report_block_sources" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "email_report_block_sources_template_id_idx" ON "email_report_block_sources" USING btree ("template_id");--> statement-breakpoint
ALTER TABLE "dashboard_widget_metrics" ADD CONSTRAINT "dashboard_widget_metrics_widget_sort_unique" UNIQUE("widget_id","sort_order");--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_organization_id_number_unique" UNIQUE("organization_id","number");--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_organization_parent_name_unique" UNIQUE NULLS NOT DISTINCT("organization_id","parent_id","name");--> statement-breakpoint
ALTER TABLE "dashboards" ADD CONSTRAINT "dashboards_time_range_check" CHECK ("dashboards"."time_range" in ('1h', '6h', '24h', '7d', '30d', 'today', 'yesterday', 'this_week', 'this_month', 'current_shift', 'previous_shift', 'custom'));--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD CONSTRAINT "dashboard_widgets_time_range_check" CHECK ("dashboard_widgets"."time_range" in ('1h', '6h', '24h', '7d', '30d', 'today', 'yesterday', 'this_week', 'this_month', 'current_shift', 'previous_shift', 'custom'));--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD CONSTRAINT "dashboard_widgets_min_max_check" CHECK ("dashboard_widgets"."min_value" is null or "dashboard_widgets"."max_value" is null or "dashboard_widgets"."min_value" < "dashboard_widgets"."max_value");--> statement-breakpoint
ALTER TABLE "device_templates" ADD CONSTRAINT "device_templates_run_rule_consistent_check" CHECK (("device_templates"."run_metric_key" is null and "device_templates"."run_rule" is null and "device_templates"."run_threshold" is null)
        or ("device_templates"."run_rule" = 'changes' and "device_templates"."run_metric_key" is not null and "device_templates"."run_threshold" is null)
        or ("device_templates"."run_rule" = 'above' and "device_templates"."run_metric_key" is not null and "device_templates"."run_threshold" is not null));--> statement-breakpoint
ALTER TABLE "device_templates" ADD CONSTRAINT "device_templates_counts_per_unit_check" CHECK ("device_templates"."counts_per_unit" > 0);--> statement-breakpoint
ALTER TABLE "device_templates" ADD CONSTRAINT "device_templates_ideal_per_hour_check" CHECK ("device_templates"."ideal_per_hour" is null or "device_templates"."ideal_per_hour" > 0);--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_target_qty_check" CHECK ("jobs"."target_qty" is null or "jobs"."target_qty" > 0);--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_rejected_qty_check" CHECK ("jobs"."rejected_qty" >= 0);--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_ideal_per_hour_check" CHECK ("jobs"."ideal_per_hour" is null or "jobs"."ideal_per_hour" > 0);--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_align_check" CHECK ("email_report_blocks"."align" in ('left', 'center', 'right'));--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_chart_type_check" CHECK ("email_report_blocks"."chart_type" in ('line', 'area', 'bar'));--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_aggregation_check" CHECK ("email_report_blocks"."aggregation" in ('latest', 'avg', 'min', 'max', 'sum', 'count', 'increase'));--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_bucket_size_check" CHECK ("email_report_blocks"."bucket_size" in ('auto', '1m', '5m', '15m', '1h', '6h', '1d', '1w'));--> statement-breakpoint
ALTER TABLE "email_report_blocks" ADD CONSTRAINT "email_report_blocks_level_check" CHECK ("email_report_blocks"."level" is null or "email_report_blocks"."level" between 1 and 3);