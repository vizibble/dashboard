CREATE INDEX "alert_events_device_id_idx" ON "alert_events" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "alert_states_device_id_idx" ON "alert_states" USING btree ("device_id");