-- Mock alerts and one daily report for the power-press factory. Run after manufacturing.sql.
-- Re-runnable: rows use "aaaa0000-" ids and are deleted first.
-- Run:  docker exec -i vizibble-postgres-1 psql -U vizibble -d vizibble < server/mock/alerts-reports.sql

\set ON_ERROR_STOP on
select id as org from organization order by created_at limit 1 \gset
select id as usr, email from "user" order by created_at limit 1 \gset

create function pg_temp.mid(text) returns text language sql immutable as
$$ select 'aaaa0000-' || substr(h, 1, 4) || '-4' || substr(h, 5, 3) || '-8' || substr(h, 8, 3) || '-' || substr(h, 11, 12)
   from (select md5($1) as h) x $$;

begin;

delete from alert_rules where id ~ '^aaaa0000-';    -- sources, states and events go with them
delete from email_reports where id ~ '^aaaa0000-';  -- blocks, sources and recipients go with them

-- Alerts ------------------------------------------------------------------------------------
insert into alert_rules (id, organization_id, name, metric_key, operator, threshold, frequency, calculation, created_by) values
  (pg_temp.mid('mock-alert-vib'),  :'org', 'PB-05 vibration high',      'vibration',   'above', 4,  'instant', 'latest', :'usr'),
  (pg_temp.mid('mock-alert-air'),  :'org', 'Air pressure low',          'pressure',    'below', 6,  'hourly',  'avg',    :'usr'),
  (pg_temp.mid('mock-alert-heat'), :'org', 'Press hall too hot',        'temperature', 'above', 38, 'instant', 'latest', :'usr');

insert into alert_rule_sources (id, organization_id, rule_id, device_id, location_id, template_id) values
  (pg_temp.mid('mock-alert-vib-s'),  :'org', pg_temp.mid('mock-alert-vib'),  pg_temp.mid('mock-device-pb05'), null, null),
  (pg_temp.mid('mock-alert-air-s'),  :'org', pg_temp.mid('mock-alert-air'),  null, null, pg_temp.mid('mock-tpl-compressor')),
  (pg_temp.mid('mock-alert-heat-s'), :'org', pg_temp.mid('mock-alert-heat'), null, null, pg_temp.mid('mock-tpl-env'));

-- Daily report ------------------------------------------------------------------------------
insert into email_reports (id, organization_id, name, subject, frequency, send_time, period, email_title, created_by) values
  (pg_temp.mid('mock-report-daily'), :'org', 'Daily plant summary', 'Apex Press Works: yesterday', 'daily', '07:00', 'yesterday',
   'Yesterday at Apex Press Works', :'usr');

insert into email_report_blocks (id, organization_id, report_id, position, type, text, level, title, metric_key, aggregation, chart_type, bucket_size) values
  (pg_temp.mid('mock-rb-1'), :'org', pg_temp.mid('mock-report-daily'), 0, 'heading',       'Plant summary', 1, null,                null,     null,  null,   null),
  (pg_temp.mid('mock-rb-2'), :'org', pg_temp.mid('mock-report-daily'), 1, 'kpi',           null,            null, 'Energy used',    'energy', 'increase', null,   null),
  (pg_temp.mid('mock-rb-3'), :'org', pg_temp.mid('mock-report-daily'), 2, 'chart',         null,            null, 'Main incomer load', 'power', 'avg', 'line', '1h'),
  (pg_temp.mid('mock-rb-4'), :'org', pg_temp.mid('mock-report-daily'), 3, 'device_status', null,            null, 'Devices',        null,     null,  null,   null);

insert into email_report_block_sources (id, organization_id, block_id, device_id, location_id, template_id) values
  (pg_temp.mid('mock-rb-2-s'), :'org', pg_temp.mid('mock-rb-2'), pg_temp.mid('mock-device-m-main'), null, null),
  (pg_temp.mid('mock-rb-3-s'), :'org', pg_temp.mid('mock-rb-3'), pg_temp.mid('mock-device-m-main'), null, null),
  (pg_temp.mid('mock-rb-4-s'), :'org', pg_temp.mid('mock-rb-4'), null, pg_temp.mid('mock-factory'), null);

insert into email_report_recipients (id, organization_id, report_id, email) values
  (pg_temp.mid('mock-report-daily-to'), :'org', pg_temp.mid('mock-report-daily'), :'email');

commit;
