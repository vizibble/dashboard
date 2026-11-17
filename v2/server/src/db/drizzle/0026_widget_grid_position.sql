ALTER TABLE "dashboard_widgets" DROP CONSTRAINT "dashboard_widgets_layout_check";--> statement-breakpoint
DROP INDEX "dashboard_widgets_dashboard_sort_order_idx";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ALTER COLUMN "x" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ALTER COLUMN "x" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "dashboard_widgets_dashboard_position_idx" ON "dashboard_widgets" USING btree ("dashboard_id","y","x");--> statement-breakpoint
ALTER TABLE "dashboard_widgets" DROP COLUMN "sort_order";--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD CONSTRAINT "dashboard_widgets_layout_check" CHECK ("dashboard_widgets"."x" >= 0 and "dashboard_widgets"."y" >= 0 and "dashboard_widgets"."width" >= 1 and "dashboard_widgets"."x" + "dashboard_widgets"."width" <= 12
        and "dashboard_widgets"."height" between 1 and 8);