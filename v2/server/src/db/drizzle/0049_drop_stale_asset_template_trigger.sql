-- The trigger still queried "device_templates", renamed to "asset_templates", so every asset insert failed.
-- The in-organisation composite foreign keys on assets already enforce the same rule.
DROP TRIGGER IF EXISTS "devices_template_scope_check" ON "assets";--> statement-breakpoint
DROP FUNCTION IF EXISTS "validate_device_template_scope"();
