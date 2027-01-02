ALTER TABLE "job_rejects" DROP CONSTRAINT "job_rejects_job_card_id_job_cards_id_fk";
--> statement-breakpoint
DROP INDEX "job_rejects_job_card_idx";--> statement-breakpoint
ALTER TABLE "job_rejects" ALTER COLUMN "job_run_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "job_rejects" DROP COLUMN "job_card_id";--> statement-breakpoint
DROP TABLE "job_cards";
