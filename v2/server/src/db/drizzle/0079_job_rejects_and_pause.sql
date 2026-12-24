CREATE TABLE "job_rejects" (
	"id" text PRIMARY KEY NOT NULL,
	"job_card_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"quantity" double precision NOT NULL,
	"reason" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_rejects_quantity_positive_check" CHECK ("job_rejects"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "job_cards" ADD COLUMN "paused" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "job_cards" ADD COLUMN "remaining" double precision;--> statement-breakpoint
ALTER TABLE "job_rejects" ADD CONSTRAINT "job_rejects_job_card_id_job_cards_id_fk" FOREIGN KEY ("job_card_id") REFERENCES "public"."job_cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_rejects" ADD CONSTRAINT "job_rejects_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_rejects_job_card_idx" ON "job_rejects" USING btree ("job_card_id");