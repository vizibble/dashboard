-- Telemetry is keyed by asset_id now; the trigger still looked up the removed devices.template_version_id.
CREATE OR REPLACE FUNCTION "validate_telemetry_metric_type"() RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  metric_data_type text;
BEGIN
  SELECT md.data_type
  INTO metric_data_type
  FROM assets AS a
  INNER JOIN template_metrics AS tm
    ON tm.template_version_id = a.template_version_id
  INNER JOIN metric_definitions AS md
    ON md.id = tm.metric_definition_id
   AND md.key = NEW.metric_key
  WHERE a.id = NEW.asset_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Telemetry metric is not defined by the asset template'
      USING ERRCODE = '23514';
  END IF;

  IF metric_data_type IN ('number', 'integer') THEN
    IF NEW.value_numeric IS NULL
       OR NEW.value_text IS NOT NULL
       OR NEW.value_boolean IS NOT NULL THEN
      RAISE EXCEPTION 'Telemetry value does not match the numeric metric type'
        USING ERRCODE = '23514';
    END IF;
    IF metric_data_type = 'integer'
       AND NEW.value_numeric <> trunc(NEW.value_numeric) THEN
      RAISE EXCEPTION 'Integer metrics require integer values'
        USING ERRCODE = '23514';
    END IF;
  ELSIF metric_data_type = 'string' THEN
    IF NEW.value_text IS NULL
       OR NEW.value_numeric IS NOT NULL
       OR NEW.value_boolean IS NOT NULL THEN
      RAISE EXCEPTION 'Telemetry value does not match the string metric type'
        USING ERRCODE = '23514';
    END IF;
  ELSIF metric_data_type = 'boolean' THEN
    IF NEW.value_boolean IS NULL
       OR NEW.value_numeric IS NOT NULL
       OR NEW.value_text IS NOT NULL THEN
      RAISE EXCEPTION 'Telemetry value does not match the boolean metric type'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
