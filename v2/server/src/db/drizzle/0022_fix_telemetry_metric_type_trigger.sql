-- 0007 moved metric key/data_type from template_metrics to metric_definitions, but the
-- ingest type-check trigger from 0002 still read template_metrics.key, so every insert failed.
CREATE OR REPLACE FUNCTION public.validate_telemetry_metric_type()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  metric_data_type text;
BEGIN
  SELECT md.data_type
  INTO metric_data_type
  FROM devices AS d
  INNER JOIN template_metrics AS tm
    ON tm.template_version_id = d.template_version_id
  INNER JOIN metric_definitions AS md
    ON md.id = tm.metric_definition_id
   AND md.key = NEW.metric_key
  WHERE d.id = NEW.device_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Telemetry metric is not defined by the device template'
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
