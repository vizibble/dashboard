CREATE TABLE "ai_pending_approvals" (
	"id" text PRIMARY KEY NOT NULL,
	"identity_id" text NOT NULL,
	"summary" text NOT NULL,
	"state_encrypted" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ai_pending_approvals_identity_id_unique" UNIQUE("identity_id")
);
--> statement-breakpoint
CREATE TABLE "ai_tool_calls" (
	"id" text PRIMARY KEY NOT NULL,
	"channel" text NOT NULL,
	"request_id" text,
	"user_id" text NOT NULL,
	"organisation_id" text,
	"client_id" text,
	"tool_name" text NOT NULL,
	"status" text NOT NULL,
	"error_code" text,
	"error_message" text,
	"duration_ms" integer NOT NULL,
	"result_bytes" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_tool_calls_channel_check" CHECK ("ai_tool_calls"."channel" in ('mcp', 'whatsapp')),
	CONSTRAINT "ai_tool_calls_status_check" CHECK ("ai_tool_calls"."status" in ('ok', 'error'))
);
--> statement-breakpoint
CREATE TABLE "ai_webhook_events" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"external_id" text NOT NULL,
	"message_type" text,
	"status" text DEFAULT 'received' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "ai_webhook_events_kind_check" CHECK ("ai_webhook_events"."kind" in ('message', 'status')),
	CONSTRAINT "ai_webhook_events_status_check" CHECK ("ai_webhook_events"."status" in ('received', 'processed', 'ignored', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "ai_whatsapp_identities" (
	"id" text PRIMARY KEY NOT NULL,
	"external_id_hash" text NOT NULL,
	"external_id_encrypted" text NOT NULL,
	"user_id" text NOT NULL,
	"grant_id" text NOT NULL,
	"grant_token_encrypted" text NOT NULL,
	"default_organisation_id" text,
	"active_organisation_id" text,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone,
	CONSTRAINT "ai_whatsapp_identities_external_id_hash_unique" UNIQUE("external_id_hash")
);
--> statement-breakpoint
ALTER TABLE "ai_pending_approvals" ADD CONSTRAINT "ai_pending_approvals_identity_id_ai_whatsapp_identities_id_fk" FOREIGN KEY ("identity_id") REFERENCES "public"."ai_whatsapp_identities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_whatsapp_identities" ADD CONSTRAINT "ai_whatsapp_identities_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_pending_approvals_expires_idx" ON "ai_pending_approvals" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "ai_tool_calls_user_created_idx" ON "ai_tool_calls" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_tool_calls_created_idx" ON "ai_tool_calls" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_webhook_events_kind_external_unique" ON "ai_webhook_events" USING btree ("kind","external_id");--> statement-breakpoint
CREATE INDEX "ai_webhook_events_received_idx" ON "ai_webhook_events" USING btree ("received_at");--> statement-breakpoint
CREATE INDEX "ai_whatsapp_identities_user_idx" ON "ai_whatsapp_identities" USING btree ("user_id");