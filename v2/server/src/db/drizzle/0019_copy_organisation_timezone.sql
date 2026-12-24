-- Move each organisation's timezone into organisation_settings before the old column is dropped.
INSERT INTO "organisation_settings" ("organization_id", "timezone")
SELECT "id", "timezone" FROM "organization"
ON CONFLICT ("organization_id") DO UPDATE SET "timezone" = EXCLUDED."timezone";
