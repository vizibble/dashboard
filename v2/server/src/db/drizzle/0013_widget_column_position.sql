ALTER TABLE "dashboard_widgets" DROP CONSTRAINT "dashboard_widgets_layout_check";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD COLUMN "x" integer;--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD CONSTRAINT "dashboard_widgets_layout_check" CHECK ("dashboard_widgets"."width" between 1 and 12 and "dashboard_widgets"."height" between 1 and 8 and "dashboard_widgets"."sort_order" >= 0
        and ("dashboard_widgets"."x" is null or "dashboard_widgets"."x" between 0 and 11));