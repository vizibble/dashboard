-- Mock data: a power-press company, 7 production days ending now (Asia/Kolkata, two shifts).
-- Fills the first organisation. Rows it creates have ids starting with "aaaa0000-"; a re-run deletes
-- them first and rebuilds everything up to the current time.
-- Run:  docker exec -i vizibble-postgres-1 psql -U vizibble -d vizibble < server/mock/power-press.sql
-- Then: docker restart vizibble-worker-1   (drops the schedules of deleted reports)

\set ON_ERROR_STOP on
select id as org from organization order by created_at limit 1 \gset
select id as usr, email from "user" order by created_at limit 1 \gset

-- A readable key as a stable UUID that carries the marker.
create function pg_temp.mid(text) returns text language sql immutable as
$$ select 'aaaa0000-' || substr(h, 1, 4) || '-4' || substr(h, 5, 3) || '-8' || substr(h, 8, 3) || '-' || substr(h, 11, 12)
   from (select md5($1) as h) x $$;
-- A stable pseudo-random whole number from 0 to n - 1.
create function pg_temp.pick(text, int) returns int language sql immutable as
$$ select ((hashtext($1)::bigint & 2147483647) % $2)::int $$;

begin;
select setseed(0.42);

-- 1. Clean up ------------------------------------------------------------------------------
delete from email_reports where id like 'aaaa0000-%';
delete from alert_rules where id like 'aaaa0000-%';
delete from dashboards where id like 'aaaa0000-%';
delete from telemetry where device_id like 'aaaa0000-%';
delete from devices where id like 'aaaa0000-%';  -- jobs, rejects, stops and context go with them
delete from device_templates where id like 'aaaa0000-%';
delete from parameter_options where id like 'aaaa0000-%';
delete from parameters where id like 'aaaa0000-%';
delete from organisation_shifts where id like 'aaaa0000-%';
delete from locations l where id like 'aaaa0000-%' and not exists (select 1 from locations c where c.parent_id = l.id);
delete from locations l where id like 'aaaa0000-%' and not exists (select 1 from locations c where c.parent_id = l.id);
delete from locations l where id like 'aaaa0000-%';

-- 2. Working day, locations, lists -----------------------------------------------------------
update organization set day_start = '06:00', timezone = 'Asia/Kolkata' where id = :'org';

insert into organisation_shifts (id, organization_id, name, start_time, end_time) values
  (pg_temp.mid('shift-a'), :'org', 'Morning shift', '06:00', '14:00'),
  (pg_temp.mid('shift-b'), :'org', 'Evening shift', '14:00', '22:00');

insert into locations (id, organization_id, parent_id, name, can_have_children) values
  (pg_temp.mid('loc-unit'),    :'org', null,                       'Vardhan Pressworks',    true),
  (pg_temp.mid('loc-shop'),    :'org', pg_temp.mid('loc-unit'),    'Press Shop',            true),
  (pg_temp.mid('loc-utility'), :'org', pg_temp.mid('loc-unit'),    'Utility Room',          false),
  (pg_temp.mid('loc-blank'),   :'org', pg_temp.mid('loc-shop'),    'Blanking Line',         false),
  (pg_temp.mid('loc-draw'),    :'org', pg_temp.mid('loc-shop'),    'Deep Draw Bay',         false),
  (pg_temp.mid('loc-prog'),    :'org', pg_temp.mid('loc-shop'),    'Progressive Line',      false),
  (pg_temp.mid('loc-finish'),  :'org', pg_temp.mid('loc-shop'),    'Forming Cell',          false);

create temp table reason (key text, name text, note text);
insert into reason values
  ('tea',      'Tea break',           null),
  ('die',      'Die change',          'Next die set and first-piece approval'),
  ('material', 'Coil not available',  'Waiting for coil from store'),
  ('clutch',   'Clutch or brake fault', 'Clutch air pressure adjusted'),
  ('feeder',   'Feeder jam',          'Strip misfeed cleared'),
  ('tool',     'Tool damage',         'Punch reground'),
  ('quality',  'Quality check',       null),
  ('pm',       'Planned maintenance', 'Lubrication and guide check');

-- 3. Parameters and templates ----------------------------------------------------------------
insert into parameters (id, organization_id, key, label, kind, unit, symbol, data_type, formula, uses_list, recorded_on) values
  (pg_temp.mid('param-tonnage'), :'org', 'tonnage', 'Press force', 'reading', 'Tonne', 't', 'number', null, false, 'device'),
  (pg_temp.mid('param-die'), :'org', 'die_number', 'Die number', 'context', null, null, 'string', null, true, 'device'),
  (pg_temp.mid('param-fixed'), :'org', 'fixed_by', 'Fixed by', 'context', null, null, 'string', null, true, 'stop'),
  (pg_temp.mid('param-kva'), :'org', 'apparent_power', 'Apparent power', 'calculated', 'Kilovolt-ampere', 'kVA', 'number', 'voltage * current * 1.732 / 1000', false, 'device');

insert into device_templates (id, organization_id, name, description, run_metric_key, run_rule, run_threshold, off_after_minutes) values
  (pg_temp.mid('tpl-press'),      :'org', 'Power Press',    'Mechanical power press with a stroke counter.', 'count', 'changes', null, 30),
  (pg_temp.mid('tpl-compressor'), :'org', 'Air Compressor', 'Screw compressor for clutches and die cushions.', 'power', 'above', 5, 30),
  (pg_temp.mid('tpl-meter'),      :'org', 'Energy Meter',   'Three-phase meter on the main incomer.', null, null, null, 30),
  (pg_temp.mid('tpl-room'),       :'org', 'Room Sensor',    'Temperature, humidity and CO₂ in the press shop.', null, null, null, 30);

insert into template_parameters (id, template_id, parameter_id, required)
select pg_temp.mid('tp-' || v.tpl || '-' || p.key), pg_temp.mid('tpl-' || v.tpl), p.id, p.key in ('operator','item','stop_reason')
from (values
  ('press', array['count','power','current','vibration','temperature','tonnage',
                  'operator','item','target','ideal_rate','counts_per_unit','rejected','die_number',
                  'stop_reason','fixed_by','reject_reason']),
  ('compressor', array['running','status','pressure','power','temperature','stop_reason']),
  ('meter', array['power','energy','voltage','current','power_factor','frequency','apparent_power']),
  ('room', array['temperature','humidity','co2'])
) v(tpl, keys)
join parameters p on p.key = any(v.keys) and (p.organization_id is null or p.organization_id = :'org');

-- 4. Pick lists: items (with their rates), operators, dies --------------------------------------
create temp table item (line text, n int, name text, rate int, cpu numeric, die text);
insert into item values
  ('blank',  0, 'Mounting Bracket MB-204', 2400, 1,   'D-204'),
  ('blank',  1, 'Flange Blank FB-118',     2700, 1,   'D-118'),
  ('draw',   0, 'Oil Sump Shell OS-31',     720, 1,   'D-031'),
  ('draw',   1, 'Motor End Cover EC-77',    900, 1,   'D-077'),
  ('prog',   0, 'Relay Terminal RT-09',    4800, 0.5, 'D-009'),  -- two pieces per stroke
  ('prog',   1, 'Seat Belt Anchor SA-55',  2100, 1,   'D-055'),
  ('finish', 0, 'Hinge Plate HP-62',       1800, 1,   'D-062'),
  ('finish', 1, 'Washer Cup WC-14',        2100, 1,   'D-014');

create temp table operator as
select (n - 1)::int as n, name from unnest(array['Ramesh Kumar','Gurpreet Singh','Amit Sharma','Harpreet Kaur',
  'Sunil Verma','Manoj Tiwari','Deepak Chauhan','Naveen Joshi','Rajesh Yadav','Jaswinder Singh']) with ordinality o(name, n);

insert into parameter_options (id, organization_id, parameter_id, name)
select pg_temp.mid('opt-' || p.key || '-' || o.name), :'org', p.id, o.name
from (select 'item' as key, name from item
      union all select 'operator', name from operator
      union all select 'die_number', die from item) o
join parameters p on p.key = o.key and (p.organization_id is null or p.organization_id = :'org');

-- Choosing an item fills in its rates and its die.
update parameters set filled_by_id = (select id from parameters where key = 'item' and organization_id is null)
where id = pg_temp.mid('param-die');
insert into parameter_option_values (option_id, parameter_id, value_text, value_number)
select pg_temp.mid('opt-item-' || i.name), p.id, v.txt, v.num
from item i cross join lateral (values
  ('ideal_rate', null, i.rate::float8), ('counts_per_unit', null, i.cpu::float8), ('die_number', i.die, null)
) v(key, txt, num)
join parameters p on p.key = v.key and (p.organization_id is null or p.organization_id = :'org');

insert into parameter_options (id, organization_id, parameter_id, name)
select pg_temp.mid('reason-' || r.key), :'org', p.id, r.name
from reason r join parameters p on p.key = 'stop_reason' and p.organization_id is null
union all select pg_temp.mid('fixer-' || name), :'org', pg_temp.mid('param-fixed'), name
from unnest(array['Balwinder Singh', 'Tool room']) name;

-- 5. Devices ----------------------------------------------------------------------------------
-- speed: how close to the ideal rate the press usually runs.
create temp table press (n int, code text, name text, line text, tonnage int, kw numeric, speed numeric);
insert into press values
  (0, 'bl01', 'BL-01 · 110T C-Frame',      'blank',  110, 11,   0.94),
  (1, 'bl02', 'BL-02 · 110T C-Frame',      'blank',  110, 11,   0.86),
  (2, 'dp01', 'DP-01 · 400T H-Frame',      'draw',   400, 45,   0.91),
  (3, 'dp02', 'DP-02 · 250T H-Frame',      'draw',   250, 30,   0.88),
  (4, 'pr01', 'PR-01 · 160T Progressive',  'prog',   160, 18.5, 0.96),
  (5, 'pr02', 'PR-02 · 160T Progressive',  'prog',   160, 18.5, 0.92),
  (6, 'fn01', 'FN-01 · 63T C-Frame',       'finish',  63, 5.5,  0.93),
  (7, 'fn02', 'FN-02 · 63T C-Frame',       'finish',  63, 5.5,  0.84);

create temp table device as
select code, name, 'press' as tpl, line as loc from press
union all values
  ('ac01',  'AC-01 Compressor 37 kW', 'compressor', 'utility'),
  ('ac02',  'AC-02 Compressor 22 kW', 'compressor', 'utility'),
  ('meter', 'Main Incomer Meter',     'meter',      'utility'),
  ('room',  'Press Shop Sensor',      'room',       'shop');

-- Each device's key is 'mock-key-' || code, e.g. send x-device-key: mock-key-bl01.
insert into devices (id, organization_id, name, template_id, location_id, device_key)
select pg_temp.mid('device-' || code), :'org', name, pg_temp.mid('tpl-' || tpl), pg_temp.mid('loc-' || loc),
       encode(sha256(convert_to('mock-key-' || code, 'UTF8')), 'hex') from device;

-- 6. Shifts worked: one job per press and shift --------------------------------------------------
create temp table clk as
select date_trunc('minute', now()) as now_ts,
       date_trunc('day', now() at time zone 'Asia/Kolkata' - interval '6 hours') as today;

create temp table work as
select p.*, s.letter, (c.today - g.back * interval '1 day') as day,
       t.starts, t.starts + interval '8 hours' as ends,
       t.starts <= c.now_ts and c.now_ts < t.starts + interval '8 hours' as live,
       p.code || to_char(c.today - g.back * interval '1 day', 'YYMMDD') || s.letter as key
from press p cross join clk c cross join generate_series(0, 6) g(back)
cross join (values ('A', interval '6 hours'), ('B', interval '14 hours')) s(letter, at)
cross join lateral (select (c.today - g.back * interval '1 day' + s.at) at time zone 'Asia/Kolkata' as starts) t
where t.starts <= c.now_ts;

create temp table job as
select w.*, i.name as item, i.rate, i.cpu, i.die, o.name as operator,
       round(i.rate * 8 * 0.8 / 50) * 50 as target,
       -- FN-02 is running now with nobody having started its job.
       not (w.code = 'fn02' and w.live) as has_card
from work w
join item i on i.line = w.line and i.n = pg_temp.pick(w.key || 'item', 2)
join operator o on o.n = (w.n + pg_temp.pick(to_char(w.day, 'YYMMDD') || w.letter, 10)) % 10;

-- 7. Stops ------------------------------------------------------------------------------------
create temp table stop (key text, code text, reason text, starts timestamptz, ends timestamptz);

insert into stop
select key || 'die', code, 'die', starts, starts + (12 + pg_temp.pick(key || 'd', 18)) * interval '1 minute'
from (select *, lag(item) over (partition by code order by starts) as before from job) j
where before is distinct from item
union all
select key || 'tea', code, 'tea', starts + interval '225 minutes', starts + interval '240 minutes' from job
union all
-- One stop before and maybe one after the break; the windows can't overlap.
select j.key || k.k, code,
       (array['material','clutch','feeder','tool','quality','feeder','pm', null])[1 + pg_temp.pick(j.key || k.k || 'r', 8)],
       s.starts, s.starts + (8 + pg_temp.pick(j.key || k.k || 'l', 42)) * interval '1 minute'
from job j
cross join (values (1, 45, 55), (2, 260, 40)) k(k, after, chance)
cross join lateral (select j.starts + (k.after + pg_temp.pick(j.key || k.k || 'a', 110)) * interval '1 minute' as starts) s
where pg_temp.pick(j.key || k.k || 'c', 100) < k.chance;

delete from stop where ends > (select now_ts from clk);

-- DP-02 is stopped right now and nobody has said why.
delete from stop where code = 'dp02' and ends > (select now_ts - interval '40 minutes' from clk);
insert into stop select key || 'now', code, null, greatest(starts, now_ts - interval '18 minutes'), now_ts + interval '1 minute'
from job cross join clk where code = 'dp02' and live;

insert into device_stops (id, organization_id, device_id, starts_at, ends_at, note, created_by)
select pg_temp.mid('stop-' || s.key), :'org', pg_temp.mid('device-' || s.code), s.starts, s.ends, r.note, :'usr'
from stop s join reason r on r.key = s.reason;

insert into entry_values (id, stop_id, parameter_id, value_text)
select pg_temp.mid('why-' || s.key), pg_temp.mid('stop-' || s.key), p.id, r.name
from stop s join reason r on r.key = s.reason
join parameters p on p.key = 'stop_reason' and p.organization_id is null
union all
select pg_temp.mid('fixed-' || s.key), pg_temp.mid('stop-' || s.key), pg_temp.mid('param-fixed'),
       case s.reason when 'tool' then 'Tool room' else 'Balwinder Singh' end
from stop s where s.reason in ('clutch', 'feeder', 'tool');

-- 8. Press readings: strokes every minute, the rest every five; presses are off at night -----------
create temp table tick as
select j.code, j.key, j.n, j.tonnage, j.kw, j.cpu, g as ts, (s.key is null) as running,
       case when s.key is null then round(j.rate * j.cpu / 60 * least(1, j.speed + (random() - 0.5) * 0.12)) else 0 end as strokes
from job j cross join clk
cross join lateral generate_series(j.starts, least(j.ends - interval '1 minute', clk.now_ts), interval '1 minute') g
left join stop s on s.code = j.code and g >= s.starts and g < s.ends;
create index on tick (code, ts);
analyze tick;

insert into telemetry (device_id, metric_key, timestamp, value_numeric)
select pg_temp.mid('device-' || code), 'count', ts,
       150000 + n * 41873 + sum(strokes) over (partition by code order by ts) from tick;

create temp table tick5 as
select t.*, case when running then kw * (0.5 + 0.25 * random()) else kw * 0.08 end as load,
       extract(epoch from ts - (c.now_ts - interval '7 days')) / 604800 as age
from tick t cross join clk c where extract(minute from ts)::int % 5 = 0;

insert into telemetry (device_id, metric_key, timestamp, value_numeric)
select pg_temp.mid('device-' || t.code), v.key, t.ts, round(v.value::numeric, 2)
from tick5 t cross join lateral (values
  ('power', load),
  ('current', load * 1000 / (1.732 * 415 * 0.86)),
  ('tonnage', case when running then tonnage * (0.62 + 0.1 * random()) else 0 end),
  ('temperature', case when running then 48 + tonnage / 40.0 + 4 * sin(extract(epoch from ts) / 5400 + n) + random() * 1.5
                       else 41 + 2 * random() end),
  -- BL-02 gets worse over the week: a crankshaft bearing going bad.
  ('vibration', case when running then 1.4 + tonnage / 300.0 + random() * 0.4
                     + case when code = 'bl02' then 4 * age * age else 0 end else 0.1 + random() * 0.1 end)
) v(key, value);

-- 9. Job cards, their details and rejects -----------------------------------------------------------
create temp table made as
select key, sum(strokes) / max(cpu) as qty from tick group by key;

-- PR-02's last finished job was paused with some of its target left.
create temp table paused as
select key from job where code = 'pr02' and not live order by starts desc limit 1;

insert into job_cards (id, organization_id, device_id, started_at, ended_at, status, remaining, created_by)
select pg_temp.mid('job-' || j.key), :'org', pg_temp.mid('device-' || code), starts,
       case when live then null else ends end,
       case when live then 'running' when p.key is not null then 'paused' else 'ended' end,
       case when p.key is not null then greatest(400, round(target - m.qty)) end, :'usr'
from job j join made m using (key) left join paused p using (key) where has_card;

insert into device_context (id, organization_id, device_id, parameter_id, at, value_text, value_number, source, set_by)
select pg_temp.mid('ctx-' || j.key || v.key), :'org', pg_temp.mid('device-' || j.code), p.id, j.starts, v.txt, v.num, 'user', :'usr'
from job j cross join lateral (values
  ('operator', j.operator, null::float8), ('item', j.item, null), ('die_number', j.die, null),
  ('target', null, j.target), ('ideal_rate', null, j.rate), ('counts_per_unit', null, j.cpu)
) v(key, txt, num)
join parameters p on p.key = v.key and (p.organization_id is null or p.organization_id = :'org')
where j.has_card;

-- A second operator took over DP-01 halfway through some jobs.
insert into device_context (id, organization_id, device_id, parameter_id, at, value_text, source, set_by)
select pg_temp.mid('ctx-' || j.key || 'relief'), :'org', pg_temp.mid('device-dp01'), p.id, j.starts + interval '4 hours', o.name, 'user', :'usr'
from job j join operator o on o.n = pg_temp.pick(j.operator, 10) and o.name <> j.operator
join parameters p on p.key = 'operator' and p.organization_id is null
where j.code = 'dp01' and j.letter = 'A' and j.starts + interval '4 hours' < (select now_ts from clk);

-- Ending a job clears its details, unless the next job starts at that moment.
insert into device_context (id, organization_id, device_id, parameter_id, at, source, set_by)
select pg_temp.mid('ctx-' || j.key || p.key || 'end'), :'org', pg_temp.mid('device-' || j.code), p.id, j.ends, 'user', :'usr'
from job j join parameters p on p.key in ('operator','item','die_number','target','ideal_rate','counts_per_unit')
  and (p.organization_id is null or p.organization_id = :'org')
where j.has_card and not j.live
  and not exists (select 1 from job n where n.code = j.code and n.starts = j.ends and n.has_card);

insert into job_rejects (id, job_card_id, at, quantity, operator, created_by)
select pg_temp.mid('reject-' || j.key || k), pg_temp.mid('job-' || j.key), r.at,
       greatest(1, round(m.qty * (0.003 + pg_temp.pick(j.key || k || 'q', 12) / 1000.0))),
       case when j.code = 'dp01' then j.operator end, :'usr'
from job j join made m using (key) cross join generate_series(1, 2) k
cross join lateral (select j.starts + (k * 170 + pg_temp.pick(j.key || k, 60)) * interval '1 minute' as at) r
where j.has_card and r.at < (select now_ts from clk);

insert into entry_values (id, reject_id, parameter_id, value_text)
select pg_temp.mid('defect-' || j.key || k), r.id, p.id,
       (array['Burr','Crack','Wrong dimension','Scratch','Wrinkle'])[1 + pg_temp.pick(j.key || k || 'why', 5)]
from job j cross join generate_series(1, 2) k join job_rejects r on r.id = pg_temp.mid('reject-' || j.key || k)
join parameters p on p.key = 'reject_reason' and p.organization_id is null;

insert into parameter_options (id, organization_id, parameter_id, name)
select pg_temp.mid('reject-reason-' || r.name), :'org', p.id, r.name
from unnest(array['Burr','Crack','Wrong dimension','Scratch','Wrinkle']) r(name)
join parameters p on p.key = 'reject_reason' and p.organization_id is null
on conflict do nothing;

-- 10. Utilities: every five minutes, day and night ----------------------------------------------------
create temp table plant as
select g as ts, g at time zone 'Asia/Kolkata' as lt, coalesce(t.running, 0) as running, coalesce(t.load, 0) as load
from clk c
cross join lateral generate_series(date_bin('5 minutes', c.now_ts - interval '7 days', 'epoch'), c.now_ts, interval '5 minutes') g
left join (select ts, count(*) filter (where running) as running, sum(load) as load from tick5 group by ts) t on t.ts = g;

-- AC-02 loses pressure for an hour three days ago (`leak`).
create temp table comp as
select a.code, p.ts, a.leak,
  p.running >= a.needs as on_load, p.running > 0 as awake,
  case when p.running >= a.needs then a.kw * (0.7 + 0.2 * random()) when p.running > 0 then a.kw * 0.12 else 0.2 end as kw
from plant p cross join clk c
cross join lateral (values ('ac01', 37, 1, false),
  ('ac02', 22, 5, p.lt >= c.today - interval '3 days' + interval '15 hours' and p.lt < c.today - interval '3 days' + interval '16 hours')
) a(code, kw, needs, leak);

insert into telemetry (device_id, metric_key, timestamp, value_numeric)
select pg_temp.mid('device-' || c.code), v.key, c.ts, round(v.value::numeric, 2)
from comp c cross join lateral (values
  ('power', kw),
  ('pressure', case when leak then 5.3 + 0.2 * random() when on_load then 7.1 + 0.3 * random() else 6.6 + 0.2 * random() end),
  ('temperature', case when on_load then 78 + 6 * random() when awake then 58 + 3 * random() else 32 + random() end)
) v(key, value);
insert into telemetry (device_id, metric_key, timestamp, value_boolean)
select pg_temp.mid('device-' || code), 'running', ts, on_load from comp;
insert into telemetry (device_id, metric_key, timestamp, value_text)
select pg_temp.mid('device-' || code), 'status', ts,
       case when leak then 'Low pressure' when on_load then 'Loaded' when awake then 'Unloaded' else 'Standby' end from comp;

create temp table meter as
select p.ts, m.kw, m.volts, m.pf, m.kw * 1000 / (1.732 * m.volts * m.pf) as amps,
       84000 + sum(m.kw / 12) over (order by p.ts) as kwh
from plant p join (select ts, sum(kw) as kw from comp group by ts) c using (ts)
cross join lateral (select p.load + c.kw + case when p.running > 0 then 16 else 5 end as kw,
  417 - p.running * 0.7 + random() * 3 as volts, 0.9 + p.running * 0.006 + random() * 0.015 as pf) m;

insert into telemetry (device_id, metric_key, timestamp, value_numeric)
select pg_temp.mid('device-meter'), v.key, ts, round(v.value::numeric, 3)
from meter cross join lateral (values ('power', kw), ('energy', kwh), ('voltage', volts), ('current', amps),
  ('power_factor', pf), ('frequency', 50 + (random() - 0.5) * 0.12), ('apparent_power', volts * amps * 1.732 / 1000)) v(key, value)
union all
select pg_temp.mid('device-room'), v.key, ts, round(v.value::numeric, 1)
from plant cross join lateral (values
  ('temperature', 21 + 4 * sin((extract(hour from lt) + extract(minute from lt) / 60 - 9) / 3.82) + running * 0.6 + random() * 0.3),
  ('humidity', 58 - 7 * sin((extract(hour from lt) + extract(minute from lt) / 60 - 9) / 3.82) + random() * 1.5),
  ('co2', 430 + running * 45 + random() * 30)) v(key, value);

update devices d set last_seen_at = t.at, created_at = t.first
from (select device_id, max(timestamp) as at, min(timestamp) as first from telemetry group by device_id) t
where t.device_id = d.id and d.id like 'aaaa0000-%';

insert into device_inputs (organization_id, device_id, name, value_numeric, value_text, value_boolean, at)
select distinct on (device_id, metric_key) :'org', device_id, metric_key, value_numeric, value_text, value_boolean, timestamp
from telemetry where device_id like 'aaaa0000-%' and metric_key <> 'apparent_power'
order by device_id, metric_key, timestamp desc;
-- One input the template doesn't know, so the device page shows an ignored reading.
insert into device_inputs (organization_id, device_id, name, value_numeric, at, problem)
select :'org', pg_temp.mid('device-dp01'), 'oil_level', 71, now_ts, 'The device has no "oil_level" reading in its template' from clk;

-- 11. Dashboards ----------------------------------------------------------------------------------------
create temp table dash (key text, name text, descr text, scope text, loc text, device text, tpl text, tr text, is_default boolean);
insert into dash values
  ('plant',  'Plant Overview',      'Production, OEE and stops across all presses.',  'organisation', null, null, null, 'today', true),
  ('energy', 'Energy & Air',        'Main incomer, compressors and room conditions.', 'organisation', null, null, null, '7d',    false),
  ('health', 'Press Health',        'Vibration, temperature and force of every press.', 'template',   null, null, 'press', '24h', true),
  ('draw',   'Deep Draw Bay',       'DP-01 and DP-02 this shift.',                    'location',     'draw', null, null, 'current_shift', true),
  ('bl02',   'BL-02 Bearing Watch', 'Vibration has been climbing all week.',          'device',       null, 'bl02', null, '7d',  true);

insert into dashboards (id, organization_id, name, description, scope, location_id, device_id, template_id, created_by, time_range)
select pg_temp.mid('dash-' || key), :'org', name, descr, scope, pg_temp.mid('loc-' || loc), pg_temp.mid('device-' || device),
       pg_temp.mid('tpl-' || tpl), :'usr', tr from dash;
insert into default_dashboards (organization_id, scope_id, dashboard_id)
select organization_id, scope_id, id from dashboards join dash on id = pg_temp.mid('dash-' || key) where is_default
on conflict (organization_id, scope_id) do update set dashboard_id = excluded.dashboard_id;

-- src: "d:<device>" or "t:<template>", comma separated; null follows the dashboard's own scope.
create temp table w (dash text, key text, title text, type text, metric text, agg text, bucket text, split boolean,
                     x int, y int, wd int, ht int, color text, dec int, minv numeric, maxv numeric, src text);
insert into w values
  ('plant','k1','Pieces today',        'kpi','count','increase','auto',false,        0,0,3,1,'#0ea5e9',0,null,null,'t:press'),
  ('plant','k2','Plant load',           'kpi','power','latest','auto',false,          3,0,3,1,'#f59e0b',0,null,null,'d:meter'),
  ('plant','k3','Energy used',          'kpi','energy','increase','auto',false,       6,0,3,1,'#10b981',0,null,null,'d:meter'),
  ('plant','k4','Peak vibration',       'kpi','vibration','max','auto',false,         9,0,3,1,'#ef4444',1,null,null,'t:press'),
  ('plant','oee','OEE',                 'oee','count','latest','auto',true,           0,1,4,2,null,null,null,null,'t:press'),
  ('plant','st','Device status',       'status','count','latest','auto',true,        4,1,4,2,null,null,null,null,'t:press'),
  ('plant','dn','Pieces by press',     'donut','count','increase','auto',true,       8,1,4,2,null,0,null,null,'t:press'),
  ('plant','act','Running and stopped', 'activity','count','latest','auto',true,      0,3,6,3,null,null,null,null,'t:press'),
  ('plant','los','Why presses stopped', 'losses','count','latest','auto',true,        6,3,6,3,null,null,null,null,'t:press'),
  ('plant','brk','Output by operator and item','breakdown','count','latest','auto',true, 0,6,6,3,null,null,null,null,'t:press'),
  ('plant','bar','Pieces per hour',    'bar','count','increase','1h',true,           6,6,6,3,null,0,null,null,'t:press'),
  ('energy','k1','Energy this week',    'kpi','energy','increase','auto',false,       0,0,3,1,'#10b981',0,null,null,'d:meter'),
  ('energy','k2','Apparent power',      'kpi','apparent_power','latest','auto',false, 3,0,3,1,'#0ea5e9',0,null,null,'d:meter'),
  ('energy','k3','Voltage',             'kpi','voltage','avg','auto',false,           6,0,3,1,'#f59e0b',0,null,null,'d:meter'),
  ('energy','k4','Frequency',           'kpi','frequency','latest','auto',false,      9,0,3,1,'#8b5cf6',2,null,null,'d:meter'),
  ('energy','l1','Plant load',          'line','power','avg','1h',false,              0,1,9,2,'#0ea5e9',0,null,null,'d:meter'),
  ('energy','g1','Power factor',        'gauge','power_factor','latest','auto',false, 9,1,3,2,null,2,0.8,1,'d:meter'),
  ('energy','b1','Energy per day',      'bar','energy','increase','1d',false,         0,3,6,2,'#10b981',0,null,null,'d:meter'),
  ('energy','g2','AC-01 pressure',      'gauge','pressure','latest','auto',false,     6,3,3,2,null,1,0,10,'d:ac01'),
  ('energy','g3','AC-02 pressure',      'gauge','pressure','latest','auto',false,     9,3,3,2,null,1,0,10,'d:ac02'),
  ('energy','s1','Compressor status',   'state','status','raw','auto',true,           0,5,6,2,null,null,null,null,'t:compressor'),
  ('energy','s2','Compressor on load',  'state','running','raw','auto',true,          6,5,6,2,null,null,null,null,'t:compressor'),
  ('energy','l2','Press shop temperature','line','temperature','avg','1h',false,      0,7,6,2,'#ef4444',1,null,null,'t:room'),
  ('energy','l3','Humidity',            'line','humidity','avg','1h',false,           6,7,6,2,'#0ea5e9',0,null,null,'t:room'),
  ('health','k1','Peak vibration',      'kpi','vibration','max','auto',false,         0,0,4,1,'#ef4444',1,null,null,null),
  ('health','k2','Hottest press',       'kpi','temperature','max','auto',false,       4,0,4,1,'#f59e0b',0,null,null,null),
  ('health','k3','Average motor current','kpi','current','avg','auto',false,          8,0,4,1,'#8b5cf6',0,null,null,null),
  ('health','l1','Vibration',           'line','vibration','avg','auto',true,         0,1,6,3,null,1,null,null,null),
  ('health','l2','Temperature',         'line','temperature','avg','auto',true,       6,1,6,3,null,0,null,null,null),
  ('health','b1','Peak force',          'bar','tonnage','max','1h',true,              0,4,6,3,null,0,null,null,null),
  ('health','t1','Latest vibration',    'table','vibration','latest','auto',true,     6,4,6,3,null,2,null,null,null),
  ('draw','oee','OEE',                  'oee','count','latest','auto',true,           0,0,4,2,null,null,null,null,null),
  ('draw','act','Running and stopped',  'activity','count','latest','auto',true,      4,0,8,2,null,null,null,null,null),
  ('draw','k1','Pieces',               'kpi','count','increase','auto',true,         0,2,4,2,'#0ea5e9',0,null,null,null),
  ('draw','l1','Press force',           'line','tonnage','avg','auto',true,           4,2,8,2,null,0,null,null,null),
  ('draw','los','Why presses stopped',  'losses','count','latest','auto',true,        0,4,6,2,null,null,null,null,null),
  ('draw','brk','Output by operator and item','breakdown','count','latest','auto',true, 6,4,6,2,null,null,null,null,null),
  ('bl02','g1','Vibration now',         'gauge','vibration','latest','auto',false,    0,0,4,2,null,1,0,10,null),
  ('bl02','k1','Peak vibration',        'kpi','vibration','max','auto',false,         4,0,4,2,'#ef4444',1,null,null,null),
  ('bl02','k2','Temperature',           'kpi','temperature','latest','auto',false,    8,0,4,2,'#f59e0b',0,null,null,null),
  ('bl02','l1','Vibration this week',   'line','vibration','max','1h',false,          0,2,12,3,'#ef4444',1,null,null,null),
  ('bl02','t1','Readings',              'table','vibration','raw','auto',false,       0,5,12,3,null,2,null,null,null);

insert into dashboard_widgets (id, organization_id, dashboard_id, title, type, metric_key, aggregation, bucket_size, group_by,
                               compare_to, decimals, color, min_value, max_value, true_label, false_label, x, y, width, height)
select pg_temp.mid('w-' || dash || key), :'org', pg_temp.mid('dash-' || dash), title, type, metric, agg, bucket,
       case when split then 'device' end, case when type = 'kpi' then 'previous_period' end, dec, color, minv, maxv,
       case when metric = 'running' then 'On load' end, case when metric = 'running' then 'Off load' end, x, y, wd, ht from w;

insert into targets (id, organization_id, widget_id, device_id, template_id)
select pg_temp.mid('target-' || dash || key || s), :'org', pg_temp.mid('w-' || dash || key),
       case when s like 'd:%' then pg_temp.mid('device-' || substr(s, 3)) end,
       case when s like 't:%' then pg_temp.mid('tpl-' || substr(s, 3)) end
from w cross join lateral unnest(string_to_array(src, ',')) s;

insert into dashboard_widget_thresholds (id, organization_id, widget_id, value, color, label)
select pg_temp.mid('band-' || widget || value), :'org', pg_temp.mid('w-' || widget), value, color, label
from (values
  ('energyg1', 0.8, '#ef4444', 'Poor'), ('energyg1', 0.9, '#10b981', 'Good'),
  ('energyg2', 0, '#ef4444', 'Low'), ('energyg2', 6, '#10b981', 'Normal'), ('energyg2', 8.5, '#f59e0b', 'High'),
  ('energyg3', 0, '#ef4444', 'Low'), ('energyg3', 6, '#10b981', 'Normal'), ('energyg3', 8.5, '#f59e0b', 'High'),
  ('bl02g1', 0, '#10b981', 'Normal'), ('bl02g1', 3.5, '#f59e0b', 'Watch'), ('bl02g1', 5, '#ef4444', 'Act now'),
  ('bl02l1', 0, '#10b981', 'Normal'), ('bl02l1', 3.5, '#f59e0b', 'Watch'), ('bl02l1', 5, '#ef4444', 'Act now')
) t(widget, value, color, label);

-- 12. Alerts: nobody is emailed (no recipients); one firing, one resolved, one quiet, one paused ----------
insert into alert_rules (id, organization_id, name, metric_key, operator, threshold, frequency, calculation, created_by, paused_at) values
  (pg_temp.mid('alert-vib'),  :'org', 'BL-02 vibration high',       'vibration',       'above', 4.5, 'instant', 'latest', :'usr', null),
  (pg_temp.mid('alert-air'),  :'org', 'Air pressure low',           'pressure',        'below', 6,   'hourly',  'avg',    :'usr', null),
  (pg_temp.mid('alert-stop'), :'org', 'Press stopped over an hour', 'minutes_stopped', 'above', 60,  'instant', 'latest', :'usr', null),
  (pg_temp.mid('alert-room'), :'org', 'Press shop too hot',         'temperature',     'above', 38,  'daily',   'max',    :'usr', now()),
  (pg_temp.mid('alert-item'), :'org', 'New item on a press',        'item',            'changed', null, 'instant', 'latest', :'usr', null);

insert into targets (id, organization_id, alert_rule_id, device_id, template_id) values
  (pg_temp.mid('target-vib'),  :'org', pg_temp.mid('alert-vib'),  pg_temp.mid('device-bl02'), null),
  (pg_temp.mid('target-air'),  :'org', pg_temp.mid('alert-air'),  null, pg_temp.mid('tpl-compressor')),
  (pg_temp.mid('target-stop'), :'org', pg_temp.mid('alert-stop'), null, pg_temp.mid('tpl-press')),
  (pg_temp.mid('target-room'), :'org', pg_temp.mid('alert-room'), pg_temp.mid('device-room'), null),
  (pg_temp.mid('target-item'), :'org', pg_temp.mid('alert-item'), null, pg_temp.mid('tpl-press'));

create temp table first_high as
select timestamp as at, value_numeric as value from telemetry
where device_id = pg_temp.mid('device-bl02') and metric_key = 'vibration' and value_numeric > 4.5 order by timestamp limit 1;

insert into alert_events (id, organization_id, rule_id, device_id, device_name, kind, value, threshold, occurred_at, notified_at)
select pg_temp.mid('event-vib'), :'org', pg_temp.mid('alert-vib'), d.id, d.name, 'triggered', f.value, 4.5, f.at, f.at
from first_high f, devices d where d.id = pg_temp.mid('device-bl02');
insert into alert_states (organization_id, rule_id, device_id, status, value, changed_at)
select :'org', pg_temp.mid('alert-vib'), pg_temp.mid('device-bl02'), 'firing', value, at from first_high;

insert into alert_events (id, organization_id, rule_id, device_id, device_name, kind, value, threshold, period_from, period_to, occurred_at, notified_at)
select pg_temp.mid('event-air' || kind), :'org', pg_temp.mid('alert-air'), d.id, d.name, kind, value, 6,
       t.at - interval '1 hour', t.at, t.at, t.at
from devices d cross join clk c
cross join (values ('triggered', 5.4, interval '16 hours'), ('resolved', 7.2, interval '17 hours')) e(kind, value, h)
cross join lateral (select (c.today - interval '3 days' + e.h) at time zone 'Asia/Kolkata' as at) t
where d.id = pg_temp.mid('device-ac02');

-- 13. Reports: paused, so no emails go out until someone turns them on ------------------------------------
insert into email_reports (id, organization_id, name, subject, frequency, send_time, period, dashboard_id, message, created_by, paused_at) values
  (pg_temp.mid('report-daily'),  :'org', 'Daily production', 'Yesterday at the press shop', 'daily', '07:00', 'yesterday',
   pg_temp.mid('dash-plant'), 'Production, OEE and stops for yesterday.', :'usr', now()),
  (pg_temp.mid('report-weekly'), :'org', 'Weekly energy', 'Last week''s energy and air', 'weekly', '08:00', 'previous_week',
   pg_temp.mid('dash-energy'), null, :'usr', now());
insert into email_report_weekdays values (:'org', pg_temp.mid('report-weekly'), 1);
insert into email_report_recipients (id, organization_id, report_id, email)
select pg_temp.mid('to-' || r), :'org', pg_temp.mid('report-' || r), :'email' from unnest(array['daily','weekly']) r;

commit;

call refresh_continuous_aggregate('telemetry_15m', null, null);
analyze telemetry;

select 'devices' as what, count(*) from devices union all select 'jobs', count(*) from job_cards
union all select 'rejects', count(*) from job_rejects union all select 'stops', count(*) from device_stops
union all select 'readings', count(*) from telemetry union all select 'widgets', count(*) from dashboard_widgets
union all select 'alert events', count(*) from alert_events;
