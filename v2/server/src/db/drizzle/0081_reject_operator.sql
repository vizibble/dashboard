ALTER TABLE "job_rejects" ADD COLUMN "operator" text;--> statement-breakpoint
CREATE INDEX "job_cards_device_ended_idx" ON "job_cards" USING btree ("device_id","ended_at");