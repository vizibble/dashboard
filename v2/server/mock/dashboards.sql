-- Mock dashboards for the press factory in manufacturing.sql (run that first).
-- Re-runnable: every row it creates has an id starting with "aaaa0000-" and is deleted first.
-- Run:  docker exec -i vizibble-postgres-1 psql -U vizibble -d vizibble < server/mock/dashboards.sql

\set ON_ERROR_STOP on
select id as org from organization order by created_at limit 1 \gset
select id as usr from "user" order by created_at limit 1 \gset

-- The app only accepts UUID ids. pg_temp.mid() turns a readable key into a stable UUID that starts
-- with aaaa0000- (the marker this script uses to find and delete its own rows).
create function pg_temp.mid(text) returns text language sql immutable as
$$ select 'aaaa0000-' || substr(h, 1, 4) || '-4' || substr(h, 5, 3) || '-8' || substr(h, 8, 3) || '-' || substr(h, 11, 12)
   from (select md5($1) as h) x $$;

begin;

delete from dashboards where id ~ '^(mock-|aaaa0000-)';  -- widgets, sources, thresholds go with them

-- Dashboards ---------------------------------------------------------------------------------
-- key, name, description, scope, target, time range
create temp table d (key text, name text, descr text, scope text, loc text, device text, tpl text, tr text);
insert into d values
  ('plant',  'Plant Overview',        'Load, press status and vibration across the whole factory.',      'organisation', null,              null,              null,                '24h'),
  ('energy', 'Energy & Utilities',    'Main incomer and the compressed-air plant.',           'organisation', null,              null,              null,                '7d'),
  ('health', 'Press Health',          'Vibration, bearing temperature and motor current for every press.', 'template',   null,              null,              pg_temp.mid('mock-tpl-press'),    '24h'),
  ('env',    'Room Environment',      'Temperature, humidity and CO2 in the production rooms.',          'template',     null,              null,              pg_temp.mid('mock-tpl-env'),      '7d'),
  ('heavy',  'Heavy Press Bay',       'The six 500-800T presses on the ground floor.',                   'location',     pg_temp.mid('mock-room-heavy'), null,              null,                'today'),
  ('halla',  'Press Hall A',          'Eight 160-250T presses on the first floor.',                      'location',     pg_temp.mid('mock-room-halla'), null,              null,                'today'),
  ('hallb',  'Press Hall B',          'Eight 100-160T presses on the first floor.',                      'location',     pg_temp.mid('mock-room-hallb'), null,              null,                'today'),
  ('light',  'Light Press Line',      'Ten 40-80T presses on the second floor.',                         'location',     pg_temp.mid('mock-room-light'), null,              null,                'today'),
  ('pb05',   'PB-05 Bearing Watch',   'Vibration on PB-05 has been climbing for two days.',                'device',        null,              pg_temp.mid('mock-device-pb05'), null,                '7d');

insert into dashboards (id, organization_id, name, description, scope, location_id, device_id, template_id,
                        created_by, visibility, is_default, time_range)
select pg_temp.mid('mock-dash-' || key), :'org', name, descr, scope, loc, device, tpl, :'usr', 'organisation', key <> 'energy', tr from d;

-- Widgets ------------------------------------------------------------------------------------
-- dash, key, title, type, metric, aggregation, bucket, split by device, x, y, w, h, colour, decimals, min, max,
-- true label, false label, sources (a:device code, t:template, none = follow the dashboard)
create temp table w (dash text, key text, title text, type text, metric text, agg text, bucket text, split boolean,
                     x int, y int, wd int, ht int, color text, dec int, minv numeric, maxv numeric,
                     tl text, fl text, src text);

-- Plant Overview
insert into w values
  ('plant','k1','Plant load now',           'kpi',   'power',        'latest','auto',false, 0,0,3,1,'#0ea5e9',0,null,null,null,null,'a:m-main'),
  ('plant','k2','Average load',            'kpi',   'power',        'avg',   'auto',false, 3,0,3,1,'#0ea5e9',0,null,null,null,null,'a:m-main'),
  ('plant','k3','Power factor',             'kpi',   'power_factor', 'latest','auto',false, 6,0,3,1,'#10b981',2,null,null,null,null,'a:m-main'),
  ('plant','k4','Compressor C-1 pressure',  'kpi',   'pressure',     'latest','auto',false, 9,0,3,1,'#8b5cf6',1,null,null,null,null,'a:c1'),
  ('plant','l1','Power by press',           'line',  'power',        'avg',   'auto',true,  0,1,8,2,null,0,null,null,null,null,'t:press'),
  ('plant','d1','Load share by press',      'donut', 'power',        'latest','auto',true,  8,1,4,2,null,0,null,null,null,null,'t:press'),
  ('plant','s1','Press running',            'activity','count',      'latest','auto',true,  0,3,6,2,null,null,null,null,null,null,'t:press'),
  ('plant','o1','Press OEE',                'oee',   'count',        'latest','auto',true,  9,3,3,2,null,null,null,null,null,null,'t:press'),
  ('plant','b1','Average power per press',  'bar',   'power',        'avg',   'auto',true,  6,3,3,2,'#0ea5e9',1,null,null,null,null,'t:press'),
  ('plant','t1','Vibration by press',       'table', 'vibration',    'latest','auto',true,  0,5,6,3,null,1,null,null,null,null,'t:press'),
  ('plant','l2','Room temperature',         'line',  'temperature',  'avg',   'auto',true,  6,5,6,3,null,1,null,null,null,null,'t:env');

-- Energy & Utilities
insert into w values
  ('energy','k1','Energy used',             'kpi',   'energy',       'increase','auto',false, 0,0,3,1,'#0ea5e9',0,null,null,null,null,'a:m-main'),
  ('energy','k2','Voltage',                 'kpi',   'voltage',      'latest','auto',false, 3,0,3,1,'#f59e0b',0,null,null,null,null,'a:m-main'),
  ('energy','k3','Frequency',               'kpi',   'frequency',    'latest','auto',false, 6,0,3,1,'#10b981',2,null,null,null,null,'a:m-main'),
  ('energy','k4','Incomer current',         'kpi',   'current',      'latest','auto',false, 9,0,3,1,'#8b5cf6',0,null,null,null,null,'a:m-main'),
  ('energy','a1','Plant power',             'area',  'power',        'avg',   '1h',  false, 0,1,8,2,'#0ea5e9',0,null,null,null,null,'a:m-main'),
  ('energy','g1','Power factor',            'gauge', 'power_factor', 'latest','auto',false, 8,1,4,2,null,2,0.7,1,null,null,'a:m-main'),
  ('energy','l1','Press power',             'line',  'power',        'avg',   '1h',  true,  0,3,6,2,null,0,null,null,null,null,'t:press'),
  ('energy','l2','Compressor power',        'line',  'power',        'avg',   '1h',  true,  6,3,6,2,null,0,null,null,null,null,'a:c1,a:c2,a:c3'),
  ('energy','g2','C-1 pressure',            'gauge', 'pressure',     'latest','auto',false, 0,5,4,2,null,1,0,10,null,null,'a:c1'),
  ('energy','g3','C-2 pressure',            'gauge', 'pressure',     'latest','auto',false, 4,5,4,2,null,1,0,10,null,null,'a:c2'),
  ('energy','g4','C-3 pressure',            'gauge', 'pressure',     'latest','auto',false, 8,5,4,2,null,1,0,10,null,null,'a:c3'),
  ('energy','s1','Compressors running',     'activity','power',      'latest',   'auto',true,  0,7,12,2,null,null,null,null,null,null,'a:c1,a:c2,a:c3');

-- Press Health (follows the template scope: every press)
insert into w values
  ('health','k1','Peak vibration',          'kpi',   'vibration',    'max',   'auto',false, 0,0,3,1,'#f59e0b',1,null,null,null,null,null),
  ('health','k2','Hottest bearing',         'kpi',   'temperature',  'max',   'auto',false, 3,0,3,1,'#ef4444',0,null,null,null,null,null),
  ('health','k3','Average motor current',   'kpi',   'current',      'avg',   'auto',false, 6,0,3,1,'#8b5cf6',0,null,null,null,null,null),
  ('health','k4','Average power per press', 'kpi',   'power',        'avg',   'auto',false, 9,0,3,1,'#0ea5e9',1,null,null,null,null,null),
  ('health','l1','Vibration',               'line',  'vibration',    'avg',   'auto',true,  0,1,6,3,null,2,null,null,null,null,null),
  ('health','l2','Bearing temperature',     'line',  'temperature',  'avg',   'auto',true,  6,1,6,3,null,1,null,null,null,null,null),
  ('health','t1','Latest vibration',        'table', 'vibration',    'latest','auto',true,  0,4,6,3,null,2,null,null,null,null,null),
  ('health','b1','Peak vibration per press','bar',   'vibration',    'max',   'auto',true,  6,4,6,3,'#f59e0b',1,null,null,null,null,null),
  ('health','s1','Press running',           'activity','count',      'latest',   'auto',true,  0,7,12,2,null,null,null,null,null,null,null);

-- Room Environment (follows the template scope: every room sensor)
insert into w values
  ('env','k1','Warmest room',               'kpi',   'temperature',  'max',   'auto',false, 0,0,4,1,'#ef4444',1,null,null,null,null,null),
  ('env','k2','Average humidity',           'kpi',   'humidity',     'avg',   'auto',false, 4,0,4,1,'#0ea5e9',0,null,null,null,null,null),
  ('env','k3','Highest CO2',                'kpi',   'co2',          'max',   'auto',false, 8,0,4,1,'#8b5cf6',0,null,null,null,null,null),
  ('env','l1','Temperature',                'line',  'temperature',  'avg',   '1h',  true,  0,1,6,2,null,1,null,null,null,null,null),
  ('env','l2','Humidity',                   'line',  'humidity',     'avg',   '1h',  true,  6,1,6,2,null,0,null,null,null,null,null),
  ('env','l3','CO2',                        'area',  'co2',          'avg',   '1h',  true,  0,3,8,2,null,0,null,null,null,null,null),
  ('env','t1','Latest temperature',         'table', 'temperature',  'latest','auto',true,  8,3,4,2,null,1,null,null,null,null,null);

-- One dashboard per press room (follows the location scope)
insert into w
select r.key, x.* from (values ('heavy'), ('halla'), ('hallb'), ('light')) r(key)
cross join (values
  ('k1','Average power',    'kpi',   'power',       'avg',   'auto',false, 0,0,3,1,'#0ea5e9',1,null::numeric,null::numeric,null,null,null),
  ('k2','Peak vibration',   'kpi',   'vibration',   'max',   'auto',false, 3,0,3,1,'#f59e0b',1,null,null,null,null,null),
  ('k3','Hottest bearing',  'kpi',   'temperature', 'max',   'auto',false, 6,0,3,1,'#ef4444',0,null,null,null,null,null),
  ('k4','Strokes',          'kpi',   'count',       'increase','auto',false, 9,0,3,1,'#8b5cf6',0,null,null,null,null,null),
  ('s1','Press running',    'activity','count',     'latest','auto',true,  0,1,6,2,null,null,null,null,null,null,null),
  ('o1','OEE',              'oee',   'count',       'latest','auto',true,  9,1,3,2,null,null,null,null,null,null,null),
  ('b1','Power per press',  'bar',   'power',       'avg',   'auto',true,  6,1,3,2,'#0ea5e9',1,null,null,null,null,null),
  ('l1','Vibration',        'line',  'vibration',   'avg',   'auto',true,  0,3,6,2,null,2,null,null,null,null,null),
  ('l2','Motor current',    'line',  'current',     'avg',   'auto',true,  6,3,6,2,null,0,null,null,null,null,null)
) x(key, title, type, metric, agg, bucket, split, x, y, wd, ht, color, dec, minv, maxv, tl, fl, src);

-- PB-05 Bearing Watch (follows the device scope)
insert into w values
  ('pb05','g1','Vibration now',             'gauge', 'vibration',    'latest','auto',false, 0,0,3,2,null,1,0,10,null,null,null),
  ('pb05','k1','Peak vibration',            'kpi',   'vibration',    'max',   'auto',false, 3,0,3,2,'#ef4444',1,null,null,null,null,null),
  ('pb05','k2','Bearing temperature',       'kpi',   'temperature',  'latest','auto',false, 6,0,3,2,'#f59e0b',0,null,null,null,null,null),
  ('pb05','k3','Motor current',             'kpi',   'current',      'latest','auto',false, 9,0,3,2,'#8b5cf6',0,null,null,null,null,null),
  ('pb05','l1','Vibration trend',           'line',  'vibration',    'avg',   '1h',  false, 0,2,12,3,'#ef4444',2,null,null,null,null,null),
  ('pb05','l2','Bearing temperature',       'line',  'temperature',  'avg',   '1h',  false, 0,5,6,2,'#f59e0b',1,null,null,null,null,null),
  ('pb05','l3','Power',                     'line',  'power',        'avg',   '1h',  false, 6,5,6,2,'#0ea5e9',1,null,null,null,null,null);

insert into dashboard_widgets (id, organization_id, dashboard_id, title, type, metric_key, aggregation, bucket_size,
                               split_by_device, compare_previous, decimals, color, min_value, max_value,
                               true_label, false_label, x, y, width, height)
select pg_temp.mid('mock-w-' || dash || '-' || key), :'org', pg_temp.mid('mock-dash-' || dash), title, type, metric, agg, bucket,
       split, true, dec, color, minv, maxv, tl, fl, x, y, wd, ht
from w;

-- Sources: "a:<device code>" is one device, "t:<template>" is every device on that template.
insert into dashboard_widget_sources (id, organization_id, widget_id, device_id, template_id)
select pg_temp.mid('mock-ws-' || w.dash || '-' || w.key || '-' || s.n), :'org', pg_temp.mid('mock-w-' || w.dash || '-' || w.key),
       case when s.item like 'a:%' then pg_temp.mid('mock-device-' || substr(s.item, 3)) end,
       case when s.item like 't:%' then pg_temp.mid('mock-tpl-' || substr(s.item, 3)) end
from w
cross join lateral unnest(string_to_array(w.src, ',')) with ordinality s(item, n)
where w.src is not null;

-- Value bands (a band starts at its value): gauges and the bearing-watch trend.
insert into dashboard_widget_thresholds (id, organization_id, widget_id, value, color, label)
select pg_temp.mid('mock-wt-' || t.widget || '-' || t.n), :'org', pg_temp.mid('mock-w-' || t.widget), t.value, t.color, t.label
from (values
  ('energy-g1', 1, 0,    '#ef4444', 'Poor'),
  ('energy-g1', 2, 0.9,  '#10b981', 'Good'),
  ('energy-g2', 1, 0,    '#ef4444', 'Low'),
  ('energy-g2', 2, 6,    '#10b981', 'Normal'),
  ('energy-g2', 3, 8,    '#f59e0b', 'High'),
  ('energy-g2', 4, 9,    '#ef4444', 'Too high'),
  ('energy-g3', 1, 0,    '#ef4444', 'Low'),
  ('energy-g3', 2, 6,    '#10b981', 'Normal'),
  ('energy-g3', 3, 8,    '#f59e0b', 'High'),
  ('energy-g3', 4, 9,    '#ef4444', 'Too high'),
  ('energy-g4', 1, 0,    '#ef4444', 'Low'),
  ('energy-g4', 2, 6,    '#10b981', 'Normal'),
  ('energy-g4', 3, 8,    '#f59e0b', 'High'),
  ('energy-g4', 4, 9,    '#ef4444', 'Too high'),
  ('pb05-g1',   1, 0,    '#10b981', 'Normal'),
  ('pb05-g1',   2, 3.5,  '#f59e0b', 'Watch'),
  ('pb05-g1',   3, 5,    '#ef4444', 'Act now'),
  ('pb05-l1',   1, 0,    '#10b981', 'Normal'),
  ('pb05-l1',   2, 3.5,  '#f59e0b', 'Watch'),
  ('pb05-l1',   3, 5,    '#ef4444', 'Act now'),
  ('health-k1', 1, 0,    '#10b981', 'Normal'),
  ('health-k1', 2, 3.5,  '#f59e0b', 'Watch'),
  ('health-k1', 3, 5,    '#ef4444', 'Act now')
) t(widget, n, value, color, label);

commit;

select d.name, count(w.id) as widgets
from dashboards d left join dashboard_widgets w on w.dashboard_id = d.id
where d.id ~ '^(mock-|aaaa0000-)' group by d.name order by d.name;
