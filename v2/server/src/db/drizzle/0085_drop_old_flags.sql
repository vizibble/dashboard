-- Locations now always include everything inside them; stop rather than silently widen a saved source.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "targets" WHERE NOT "include_child_locations" AND "location_id" IS NOT NULL) THEN
    RAISE EXCEPTION 'Some targets exclude child locations; review them before dropping include_child_locations';
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "alert_rules" DROP COLUMN "enabled";--> statement-breakpoint
ALTER TABLE "dashboards" DROP COLUMN "is_default";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" DROP COLUMN "split_by_device";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" DROP COLUMN "compare_previous";--> statement-breakpoint
ALTER TABLE "job_cards" DROP COLUMN "paused";--> statement-breakpoint
ALTER TABLE "email_reports" DROP COLUMN "enabled";--> statement-breakpoint
ALTER TABLE "targets" DROP COLUMN "include_child_locations";--> statement-breakpoint
ALTER TABLE "parameters" DROP COLUMN "is_counter";