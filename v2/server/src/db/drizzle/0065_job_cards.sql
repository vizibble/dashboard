CREATE TABLE "job_cards" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"device_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_cards_ends_after_start_check" CHECK ("job_cards"."ended_at" is null or "job_cards"."ended_at" > "job_cards"."started_at")
);
--> statement-breakpoint
ALTER TABLE "job_cards" ADD CONSTRAINT "job_cards_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_cards" ADD CONSTRAINT "job_cards_device_same_organization_fk" FOREIGN KEY ("organization_id","device_id") REFERENCES "public"."devices"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "job_cards_device_open_unique" ON "job_cards" USING btree ("device_id") WHERE "job_cards"."ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "job_cards_device_started_unique" ON "job_cards" USING btree ("device_id","started_at");--> statement-breakpoint
CREATE INDEX "job_cards_organization_started_idx" ON "job_cards" USING btree ("organization_id","started_at");--> statement-breakpoint
ALTER TABLE "device_templates" DROP COLUMN "reject_metric_key";