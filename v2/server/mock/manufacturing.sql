-- Mock data: a power-press factory with three floors and nine rooms.
-- Re-runnable: every row it creates has an id starting with "aaaa0000-" and is deleted first.
-- Run:  docker exec -i vizibble-postgres-1 psql -U vizibble -d vizibble < server/mock/manufacturing.sql
-- Fills the first organisation, with 2 days of history ending now (Asia/Kolkata, runs every day).

\set ON_ERROR_STOP on
select id as org from organization order by created_at limit 1 \gset
select id as usr from "user" order by created_at limit 1 \gset

-- The app only accepts UUID ids. pg_temp.mid() turns a readable key into a stable UUID that starts
-- with aaaa0000- (the marker this script uses to find and delete its own rows).
create function pg_temp.mid(text) returns text language sql immutable as
$$ select 'aaaa0000-' || substr(h, 1, 4) || '-4' || substr(h, 5, 3) || '-8' || substr(h, 8, 3) || '-' || substr(h, 11, 12)
   from (select md5($1) as h) x $$;

begin;

-- 1. Clean up an earlier run ---------------------------------------------------------------
delete from telemetry where device_id ~ '^(mock-|aaaa0000-)';
delete from device_stops where id ~ '^(mock-|aaaa0000-)';
delete from jobs where id ~ '^(mock-|aaaa0000-)';
delete from devices where id ~ '^(mock-|aaaa0000-)';
delete from template_metrics where id ~ '^(mock-|aaaa0000-)';
delete from template_versions where id ~ '^(mock-|aaaa0000-)';
delete from device_templates where id ~ '^(mock-|aaaa0000-)';
delete from stop_reasons where id ~ '^(mock-|aaaa0000-)';
delete from organisation_shifts where id ~ '^(mock-|aaaa0000-)';
delete from locations where id ~ '^(mock-|aaaa0000-)' and parent_id in (select id from locations where id ~ '^(mock-|aaaa0000-)' and parent_id is not null);
delete from locations where id ~ '^(mock-|aaaa0000-)' and parent_id is not null;
delete from locations where id ~ '^(mock-|aaaa0000-)';

-- 2. Shifts, locations ---------------------------------------------------------------------
update organisation_settings set day_start = '06:00' where organization_id = :'org';

insert into organisation_shifts (id, organization_id, name, start_time, end_time) values
  (pg_temp.mid('mock-shift-a'), :'org', 'Shift A', '06:00', '14:00'),
  (pg_temp.mid('mock-shift-b'), :'org', 'Shift B', '14:00', '22:00'),
  (pg_temp.mid('mock-shift-c'), :'org', 'Shift C', '22:00', '06:00');

insert into locations (id, organization_id, parent_id, name, can_have_children) values
  (pg_temp.mid('mock-factory'),      :'org', null,           'Apex Press Works',       true),
  (pg_temp.mid('mock-floor-0'),      :'org', pg_temp.mid('mock-factory'), 'Ground Floor',           true),
  (pg_temp.mid('mock-floor-1'),      :'org', pg_temp.mid('mock-factory'), 'First Floor',            true),
  (pg_temp.mid('mock-floor-2'),      :'org', pg_temp.mid('mock-factory'), 'Second Floor',           true),
  (pg_temp.mid('mock-room-heavy'),   :'org', pg_temp.mid('mock-floor-0'), 'Heavy Press Bay',        false),
  (pg_temp.mid('mock-room-store'),   :'org', pg_temp.mid('mock-floor-0'), 'Raw Material Store',     false),
  (pg_temp.mid('mock-room-util'),    :'org', pg_temp.mid('mock-floor-0'), 'Utility Room',           false),
  (pg_temp.mid('mock-room-halla'),   :'org', pg_temp.mid('mock-floor-1'), 'Press Hall A',           false),
  (pg_temp.mid('mock-room-hallb'),   :'org', pg_temp.mid('mock-floor-1'), 'Press Hall B',           false),
  (pg_temp.mid('mock-room-tool'),    :'org', pg_temp.mid('mock-floor-1'), 'Tool Room',              false),
  (pg_temp.mid('mock-room-light'),   :'org', pg_temp.mid('mock-floor-2'), 'Light Press Line',       false),
  (pg_temp.mid('mock-room-qlab'),    :'org', pg_temp.mid('mock-floor-2'), 'Quality Lab',            false),
  (pg_temp.mid('mock-room-disp'),    :'org', pg_temp.mid('mock-floor-2'), 'Assembly & Dispatch',    false);

-- 3. Stop reasons --------------------------------------------------------------------------
insert into stop_reasons (id, organization_id, name) values
  (pg_temp.mid('mock-reason-diechange'),  :'org', 'Die change'),
  (pg_temp.mid('mock-reason-material'),   :'org', 'Material shortage'),
  (pg_temp.mid('mock-reason-mech'),       :'org', 'Mechanical breakdown'),
  (pg_temp.mid('mock-reason-elec'),       :'org', 'Electrical fault'),
  (pg_temp.mid('mock-reason-quality'),    :'org', 'Quality check'),
  (pg_temp.mid('mock-reason-crane'),      :'org', 'Waiting for crane'),
  (pg_temp.mid('mock-reason-operator'),   :'org', 'Operator absent'),
  (pg_temp.mid('mock-reason-jam'),        :'org', 'Feeder jam');

-- 4. Templates -----------------------------------------------------------------------------
insert into device_templates (id, organization_id, name, description, run_metric_key, run_rule, run_threshold, off_after_minutes, unit, counts_per_unit, ideal_per_hour) values
  (pg_temp.mid('mock-tpl-press'),      :'org', 'Mechanical Power Press', 'C-frame and H-frame mechanical power presses with a stroke counter.', 'count', 'changes', null, 10, 'pcs', 1, 1800),
  (pg_temp.mid('mock-tpl-compressor'), :'org', 'Air Compressor',         'Screw compressor feeding the press air clutches and brakes.',            'power', 'above',   5,    10, null,  1, null),
  (pg_temp.mid('mock-tpl-meter'),      :'org', 'Energy Meter',           'Three-phase feeder meter.',                                              null,    null,      null, 10, null,  1, null),
  (pg_temp.mid('mock-tpl-env'),        :'org', 'Room Sensor',            'Room temperature, humidity and CO2.',                                    null,    null,      null, 10, null,  1, null);

insert into template_versions (id, organization_id, template_id, version)
select pg_temp.mid('mock-tv-' || x), :'org', pg_temp.mid('mock-tpl-' || x), 1 from (values ('press'), ('compressor'), ('meter'), ('env')) t(x);

insert into template_metrics (id, template_version_id, metric_definition_id)
select pg_temp.mid('mock-tm-' || v.tpl || '-' || v.key), pg_temp.mid('mock-tv-' || v.tpl), md.id
from (values
  ('press','count'), ('press','power'), ('press','current'), ('press','vibration'), ('press','temperature'),
  ('compressor','pressure'), ('compressor','power'), ('compressor','current'), ('compressor','temperature'),
  ('meter','power'), ('meter','energy'), ('meter','voltage'), ('meter','current'), ('meter','power_factor'), ('meter','frequency'),
  ('env','temperature'), ('env','humidity'), ('env','co2')
) v(tpl, key)
join metric_definitions md on md.key = v.key and md.organization_id is null;

-- 5. Machines ------------------------------------------------------------------------------
-- code, name, room, tonnage, strokes/min, motor kW, shifts per day, counter counts per piece
create temp table press as
select row_number() over () as n, p.*, case when p.cpu < 1 then true else false end as multi_up
from (values
  ('hp01', 'HP-01', 'heavy', 800,  9, 75.0, 3, 1.0), ('hp02', 'HP-02', 'heavy', 800,  9, 75.0, 3, 1.0),
  ('pa01', 'PA-01', 'halla', 250, 18, 30.0, 3, 1.0), ('pa02', 'PA-02', 'halla', 250, 18, 30.0, 3, 1.0),
  ('pb05', 'PB-05', 'hallb', 100, 36, 11.0, 2, 1.0),
  ('pl01', 'PL-01', 'light',  80, 45,  7.5, 2, 1.0)
) p(code, label, room, tonnage, spm, kw, shifts, cpu);

create temp table utility (code text, name text, tpl text, room text, kw numeric, rank int);
insert into utility values
  ('c1',     'Compressor C-1 (37 kW)',     'compressor', 'util',  37, 1),
  ('c2',     'Compressor C-2 (37 kW)',     'compressor', 'util',  37, 2),
  ('c3',     'Compressor C-3 (22 kW)',     'compressor', 'util',  22, 3),
  ('m-main', 'Main Incomer',               'meter',      'util',  0,  0),
  ('e-halla','Press Hall A Sensor',        'env',        'halla', 0,  0),
  ('e-hallb','Press Hall B Sensor',        'env',        'hallb', 0,  0);

-- Each device's key is sha256('mock-key-' || code), e.g. send x-device-key: mock-key-hp01.
insert into devices (id, organization_id, name, template_version_id, location_id, device_key)
select pg_temp.mid('mock-device-' || code), :'org', label || ' · ' || tonnage || 'T Power Press', pg_temp.mid('mock-tv-press'), pg_temp.mid('mock-room-' || room),
       encode(sha256(convert_to('mock-key-' || code, 'UTF8')), 'hex') from press
union all
select pg_temp.mid('mock-device-' || code), :'org', name, pg_temp.mid('mock-tv-' || tpl), pg_temp.mid('mock-room-' || room),
       encode(sha256(convert_to('mock-key-' || code, 'UTF8')), 'hex') from utility;


-- 6. Time grid: 2 days to now, every 5 minutes ---------------------------------------------
create temp table clk as
select date_trunc('hour', now()) + floor(extract(minute from now()) / 5) * interval '5 minutes' as now_ts;

create temp table grid as
select g as ts, g at time zone 'Asia/Kolkata' as lt
from clk, generate_series(clk.now_ts - interval '2 days', clk.now_ts, interval '5 minutes') g;

create temp table days as
select d from clk, generate_series(
  date_trunc('day', clk.now_ts at time zone 'Asia/Kolkata') - interval '2 days',
  date_trunc('day', clk.now_ts at time zone 'Asia/Kolkata'), interval '1 day') d;

-- 7. Stops ---------------------------------------------------------------------------------
create temp table stop_all (id text, code text, reason text, starts_at timestamptz, ends_at timestamptz, note text);

-- Stops: up to three a day, one per 8-hour slot, so they never overlap each other.
insert into stop_all
select pg_temp.mid('mock-stop-' || p.code || '-' || to_char(d.d, 'YYMMDD') || '-u' || k.k), p.code,
       (array[pg_temp.mid('mock-reason-diechange'),pg_temp.mid('mock-reason-material'),pg_temp.mid('mock-reason-mech'),pg_temp.mid('mock-reason-elec'),
              pg_temp.mid('mock-reason-quality'),pg_temp.mid('mock-reason-crane'),pg_temp.mid('mock-reason-operator'),pg_temp.mid('mock-reason-jam')])[1 + (h.r / 13) % 8],
       s.starts, s.starts + (10 + (h.r / 7) % 51) * interval '1 minute', null
from press p
cross join days d
cross join generate_series(1, 3) k(k)
cross join lateral (select abs(hashtext(p.code || d.d::text || k.k)) as r) h
cross join lateral (select (d.d + (k.k - 1) * interval '8 hours' + ((h.r / 100) % 420) * interval '1 minute') at time zone 'Asia/Kolkata' as starts) s
where (h.r % 100) < case k.k when 1 then 65 when 2 then 35 else 15 end;

-- Keep stops inside scheduled hours and finished.
delete from stop_all u
where (
    u.ends_at > (select now_ts from clk)
    or exists (select 1 from press p where p.code = u.code and p.shifts = 2
               and (extract(hour from u.starts_at at time zone 'Asia/Kolkata') not between 6 and 21
                    or extract(hour from u.ends_at at time zone 'Asia/Kolkata') not between 6 and 21))
  );

update stop_all set note = case reason
  when pg_temp.mid('mock-reason-diechange') then 'Changeover to next die set'
  when pg_temp.mid('mock-reason-mech')      then 'Clutch/brake adjustment'
  when pg_temp.mid('mock-reason-elec')      then 'Contactor replaced'
  when pg_temp.mid('mock-reason-material')  then 'Coil not at the feeder'
  when pg_temp.mid('mock-reason-quality')   then 'First-piece approval' end
where (abs(hashtext(id)) % 3) = 0;

insert into device_stops (id, organization_id, device_id, reason_id, starts_at, ends_at, note, created_by)
select id, :'org', pg_temp.mid('mock-device-' || code), reason, starts_at, ends_at, note, :'usr' from stop_all;

-- 8. Press telemetry -----------------------------------------------------------------------
create temp table pm as
select p.code, p.n, p.room, p.tonnage, p.kw, g.ts, g.lt,
       (p.shifts = 3 or extract(hour from g.lt) between 6 and 21) as sched,
       ((p.shifts = 3 or extract(hour from g.lt) between 6 and 21) and s.id is null) as running,
       p.spm
from press p
cross join grid g
left join stop_all s on s.code = p.code and g.ts >= s.starts_at and g.ts < s.ends_at;

create temp table pm2 as
select pm.*,
  sum(case when running then round(spm * 5 * (0.92 + random() * 0.12)) else 0 end)
    over (partition by code order by ts) + 120000 + n * 7919 as strokes_total,
  case when running then kw * (0.35 + 0.45 * random())
       when sched then kw * 0.05
       else 0.15 end as kw_now
from pm;

insert into telemetry (device_id, metric_key, timestamp, value_numeric, value_boolean)
select pg_temp.mid('mock-device-' || code), 'count', ts, strokes_total, null::boolean from pm2
union all
select pg_temp.mid('mock-device-' || code), 'power', ts, round(kw_now::numeric, 2), null from pm2
union all
select pg_temp.mid('mock-device-' || code), 'current', ts, round((kw_now * 1000 / (1.732 * 415 * 0.86))::numeric, 1), null from pm2
union all
-- PB-05 slowly gets worse over the week: a bearing going bad.
select pg_temp.mid('mock-device-' || code), 'vibration', ts,
  round((case when running then 1.8 + tonnage / 300.0 + random() * 0.6 else 0.1 + random() * 0.1 end
         + case when code = 'pb05' and running
                then 3.5 * extract(epoch from (ts - (select now_ts - interval '2 days' from clk))) / 172800 else 0 end)::numeric, 2), null
from pm2
union all
select pg_temp.mid('mock-device-' || code), 'temperature', ts,
  round((case when running then 52 + tonnage / 40.0 + 8 * sin(extract(epoch from ts) / 5400 + n) + random() * 2
              when sched then 38 + 3 * sin(extract(epoch from ts) / 5400 + n)
              else 30 + 2 * sin(extract(epoch from ts) / 5400 + n) end)::numeric, 1), null
from pm2;

-- 9. Utility telemetry ---------------------------------------------------------------------
create temp table plant as
select ts,
  avg(case when running then 1.0 else 0.0 end) as demand,
  sum(kw_now) as press_kw,
  sum(kw_now) filter (where room = 'heavy') as f0_kw,
  sum(kw_now) filter (where room in ('halla', 'hallb')) as f1_kw,
  sum(kw_now) filter (where room = 'light') as f2_kw
from pm2 group by ts;

create temp table comp as
select u.code, u.kw, u.rank, p.ts, p.demand,
  (p.demand > case u.rank when 1 then 0 when 2 then 0.45 else 0.8 end) as running
from utility u cross join plant p where u.tpl = 'compressor';

create temp table comp2 as
select c.*, case when running then kw * (0.55 + 0.4 * random()) else 0.4 end as kw_now
from comp c;

insert into telemetry (device_id, metric_key, timestamp, value_numeric, value_boolean)
select pg_temp.mid('mock-device-' || code), 'power', ts, round(kw_now::numeric, 2), null::boolean from comp2
union all
select pg_temp.mid('mock-device-' || code), 'current', ts, round((kw_now * 1000 / (1.732 * 415 * 0.88))::numeric, 1), null from comp2
union all
select pg_temp.mid('mock-device-' || code), 'pressure', ts,
  round((case when running then 7.0 + 0.4 * sin(extract(epoch from ts) / 90 + rank) + random() * 0.1 else 6.2 - random() * 0.2 end)::numeric, 2), null
from comp2
union all
select pg_temp.mid('mock-device-' || code), 'temperature', ts,
  round((case when running then 78 + 10 * random() + 3 * sin(extract(epoch from ts) / 1800 + rank) else 34 + 2 * random() end)::numeric, 1), null
from comp2;

create temp table meter as
select m.code, p.ts,
  (case m.code
     when 'm-main' then p.press_kw + (select sum(kw_now) from comp2 c where c.ts = p.ts) + 18
     when 'm-f0'   then p.f0_kw + (select sum(kw_now) from comp2 c where c.ts = p.ts) + 6
     when 'm-f1'   then p.f1_kw + 5
     else p.f2_kw + 4 end) as kw,
  p.demand
from utility m cross join plant p where m.tpl = 'meter';

create temp table meter2 as
select *,
  410 + 8 * random() - demand * 4 as volts,
  least(0.98, 0.89 + 0.06 * demand + random() * 0.02) as pf
from meter;

insert into telemetry (device_id, metric_key, timestamp, value_numeric)
select pg_temp.mid('mock-device-' || code), 'power', ts, round(kw::numeric, 2) from meter2
union all
select pg_temp.mid('mock-device-' || code), 'energy', ts,
  round((52000 + sum(kw * 5 / 60.0) over (partition by code order by ts))::numeric, 2) from meter2
union all
select pg_temp.mid('mock-device-' || code), 'voltage', ts, round(volts::numeric, 1) from meter2
union all
select pg_temp.mid('mock-device-' || code), 'current', ts, round((kw * 1000 / (1.732 * volts * pf))::numeric, 1) from meter2
union all
select pg_temp.mid('mock-device-' || code), 'power_factor', ts, round(pf::numeric, 3) from meter2
union all
select pg_temp.mid('mock-device-' || code), 'frequency', ts, round((50 + (random() - 0.5) * 0.16)::numeric, 2) from meter2;

create temp table room_load as
select room, ts, avg(case when running then 1.0 else 0.0 end) as frac from pm2 group by room, ts;

create temp table env as
select u.code, u.room, g.ts, g.lt, coalesce(r.frac, 0) as frac
from utility u
cross join grid g
left join room_load r on r.room = u.room and r.ts = g.ts
where u.tpl = 'env';

insert into telemetry (device_id, metric_key, timestamp, value_numeric)
select pg_temp.mid('mock-device-' || code), 'temperature', ts,
  round((case room
     when 'qlab'  then 22.5 + 0.4 * sin(extract(hour from lt) / 3.82) + (random() - 0.5) * 0.3
     when 'store' then 23 + 3.5 * sin((extract(hour from lt) - 9) / 3.82) + (random() - 0.5) * 0.4
     else 24 + 4 * sin((extract(hour from lt) - 9) / 3.82) + 3 * frac + (random() - 0.5) * 0.4 end)::numeric, 1) from env
union all
select pg_temp.mid('mock-device-' || code), 'humidity', ts,
  round((case room when 'qlab' then 48 + (random() - 0.5) * 3
     else 55 + 8 * sin((extract(hour from lt) + 3) / 3.82) - 4 * frac + (random() - 0.5) * 2 end)::numeric, 1) from env
union all
select pg_temp.mid('mock-device-' || code), 'co2', ts,
  round((case room when 'qlab' then 450 + random() * 40 when 'store' then 430 + random() * 30
     else 430 + 380 * frac + random() * 50 end)::numeric, 0) from env;

-- 10. Job cards ----------------------------------------------------------------------------
insert into jobs (id, organization_id, device_id, number, item, operator, starts_at, ends_at,
                  target_qty, unit, counts_per_unit, ideal_per_hour, rejected_qty, notes, created_by)
select pg_temp.mid('mock-job-' || p.code || '-' || to_char(d.d, 'YYMMDD') || '-' || sh.letter), :'org', pg_temp.mid('mock-device-' || p.code),
  'JC-' || to_char(d.d, 'YYMMDD') || '-' || upper(p.code) || '-' || sh.letter,
  (case p.room
     when 'heavy' then array['Chassis cross member CM-330','Axle bracket AB-512','Brake drum half BD-77','Fuel tank half FT-12']
     when 'halla' then array['Clutch cover CC-17','Battery tray BT-90','Seat frame SF-41','Wheel disc WD-16']
     when 'hallb' then array['Door hinge DH-11','Brake shoe BS-42','Mounting plate MP-27','Chain guard CG-9']
     else array['Washer plate WP-8','Terminal clip TC-3','Motor lamination ML-6','Spring clip SC-22','Name plate NP-5'] end)
     [1 + (abs(hashtext(p.code || d.d::text)) % case p.room when 'light' then 5 else 4 end)],
  (array['Ramesh Kumar','Gurpreet Singh','Amit Sharma','Sunil Verma','Harpreet Kaur','Rajesh Yadav',
         'Manoj Tiwari','Deepak Chauhan','Jaswinder Singh','Vikram Thakur','Sandeep Rana','Naveen Joshi'])
     [1 + (abs(hashtext(p.code || d.d::text || sh.letter)) % 12)],
  (d.d + sh.s) at time zone 'Asia/Kolkata',
  case when ((d.d + sh.s) at time zone 'Asia/Kolkata') + interval '8 hours' > (select now_ts from clk) then null
       else ((d.d + sh.s) at time zone 'Asia/Kolkata') + interval '8 hours' end,
  round(p.spm * 60 / p.cpu * 8 * 0.82), 'pcs', p.cpu, round(p.spm * 60 / p.cpu),
  round(p.spm * 60 / p.cpu * 8 * 0.82 * (0.005 + random() * 0.03)),
  case when abs(hashtext(p.code || d.d::text || sh.letter)) % 7 = 0 then 'Customer priority order' end,
  :'usr'
from press p
cross join days d
cross join (values ('A', interval '6 hours', 2), ('B', interval '14 hours', 2), ('C', interval '22 hours', 3)) sh(letter, s, min_shifts)
where p.shifts >= sh.min_shifts
  and (d.d + sh.s) at time zone 'Asia/Kolkata' <= (select now_ts from clk);

-- 11. Connectivity -------------------------------------------------------------------------
update devices a set last_seen_at = (select max(timestamp) from telemetry t where t.device_id = a.id) where a.id ~ '^(mock-|aaaa0000-)';

commit;

select 'locations' as what, count(*) from locations where id ~ '^(mock-|aaaa0000-)'
union all select 'devices', count(*) from devices where id ~ '^(mock-|aaaa0000-)'
union all select 'devices', count(*) from devices where id ~ '^(mock-|aaaa0000-)'
union all select 'jobs', count(*) from jobs where id ~ '^(mock-|aaaa0000-)'
union all select 'stops', count(*) from device_stops where id ~ '^(mock-|aaaa0000-)'
union all select 'telemetry', count(*) from telemetry where device_id ~ '^(mock-|aaaa0000-)';
