ALTER TABLE "parameters" ADD COLUMN "formula" text;--> statement-breakpoint
ALTER TABLE "parameters" DROP CONSTRAINT "parameters_kind_check";--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_kind_check" CHECK ("parameters"."kind" in ('reading', 'context', 'calculated'));--> statement-breakpoint
ALTER TABLE "parameters" ADD CONSTRAINT "parameters_calculated_check" CHECK (
  ("parameters"."kind" = 'calculated' and "parameters"."formula" is not null and "parameters"."data_type" in ('number', 'integer'))
  or ("parameters"."kind" <> 'calculated' and "parameters"."formula" is null)
);
