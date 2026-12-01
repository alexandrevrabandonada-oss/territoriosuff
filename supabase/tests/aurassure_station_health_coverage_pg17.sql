\set ON_ERROR_STOP on

do $roles$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'anon') then execute 'create role anon nologin'; end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'authenticated') then execute 'create role authenticated nologin'; end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'service_role') then execute 'create role service_role nologin'; end if;
end
$roles$;

create schema if not exists aurassure_internal;
create table public.aurassure_measurements_staging (
  station_id integer not null,
  measured_at timestamptz not null,
  aggregation_period_seconds integer not null,
  primary key (station_id, measured_at, aggregation_period_seconds)
);
create table aurassure_internal.measurement_gaps (
  station_id integer not null,
  last_measured_at timestamptz not null
);
grant usage on schema aurassure_internal to service_role;
grant select, insert on public.aurassure_measurements_staging to service_role;
grant select on aurassure_internal.measurement_gaps to service_role;

\ir ../migrations/20261103165900_aurassure_station_level_operational_health.sql
\ir ../migrations/20261119120000_aurassure_station_health_distinct_slots.sql
-- Reapplication must remain safe and preserve the same behavior.
\ir ../migrations/20261119120000_aurassure_station_health_distinct_slots.sql

do $fixtures$
declare
  v_slot timestamptz := pg_catalog.date_bin(interval '15 minutes', pg_catalog.now(), timestamptz '2000-01-01 00:00:00+00');
begin
  -- 96 distinct slots plus a second timestamp in an occupied slot.
  insert into public.aurassure_measurements_staging
  select 46560, v_slot - (g.n * interval '15 minutes'), 900
  from generate_series(0, 95) as g(n);
  insert into public.aurassure_measurements_staging values
    (46560, v_slot - interval '150 minutes' + interval '3 minutes', 900);

  -- 85 distinct slots plus one duplicate in an occupied slot. A row count would cross
  -- the existing 86/96 threshold and incorrectly label this station as receiving.
  insert into public.aurassure_measurements_staging
  select 46561, v_slot - (g.n * interval '15 minutes'), 900
  from generate_series(0, 84) as g(n);
  insert into public.aurassure_measurements_staging values
    (46561, v_slot - interval '150 minutes' + interval '3 minutes', 900);
end
$fixtures$;

set role service_role;

do $assertions$
declare
  v record;
  v_utc jsonb;
  v_sp jsonb;
  v_stale timestamptz;
  v_slot timestamptz := pg_catalog.date_bin(interval '15 minutes', pg_catalog.now(), timestamptz '2000-01-01 00:00:00+00');
  v_future timestamptz := pg_catalog.now() + interval '2 hours';
begin
  select * into v from aurassure_internal.station_health where station_id = 46560;
  if v.readings_last_24h <> 96 or v.coverage_24h_percent <> 100.00 or v.collection_status <> 'receiving' then
    raise exception 'complete coverage mismatch: % / % / %', v.readings_last_24h, v.coverage_24h_percent, v.collection_status;
  end if;

  select * into v from aurassure_internal.station_health where station_id = 46561;
  if v.readings_last_24h <> 85 or v.coverage_24h_percent <> 88.54 or v.collection_status <> 'coverage_degraded' then
    raise exception 'duplicate slot inflated coverage: % / % / %', v.readings_last_24h, v.coverage_24h_percent, v.collection_status;
  end if;

  select * into v from aurassure_internal.station_health where station_id = 46562;
  if v.readings_last_24h <> 0 or v.coverage_24h_percent <> 0.00 or v.collection_status <> 'no_measurements' or v.latest_measurement_at is not null then
    raise exception 'empty station mismatch: % / % / % / %', v.readings_last_24h, v.coverage_24h_percent, v.collection_status, v.latest_measurement_at;
  end if;

  v_utc := null;
  perform pg_catalog.set_config('TimeZone', 'UTC', true);
  select jsonb_build_object(
    'latest_epoch', extract(epoch from latest_measurement_at),
    'readings_24h', readings_last_24h,
    'coverage', coverage_24h_percent,
    'status', collection_status
  ) into v_utc
  from aurassure_internal.station_health where station_id = 46561;

  perform pg_catalog.set_config('TimeZone', 'America/Sao_Paulo', true);
  select jsonb_build_object(
    'latest_epoch', extract(epoch from latest_measurement_at),
    'readings_24h', readings_last_24h,
    'coverage', coverage_24h_percent,
    'status', collection_status
  ) into v_sp
  from aurassure_internal.station_health where station_id = 46561;
  if v_utc is distinct from v_sp then
    raise exception 'coverage depends on session timezone: % vs %', v_utc, v_sp;
  end if;

  v_stale := v_slot - interval '2 hours';
  insert into public.aurassure_measurements_staging values
    (46562, v_stale, 900),
    (46562, v_future, 900);
  select * into v from aurassure_internal.station_health where station_id = 46562;
  if v.latest_measurement_at is distinct from v_stale
     or v.readings_last_24h <> 1
     or v.collection_status <> 'stale' then
    raise exception 'future-only row masked stale station: % / % / %', v.latest_measurement_at, v.readings_last_24h, v.collection_status;
  end if;
end
$assertions$;

reset role;

do $permissions$
begin
  if pg_catalog.has_table_privilege('anon', 'aurassure_internal.station_health', 'select') then
    raise exception 'anon unexpectedly has SELECT on the private operational view';
  end if;
  if pg_catalog.has_table_privilege('authenticated', 'aurassure_internal.station_health', 'select') then
    raise exception 'authenticated unexpectedly has SELECT on the private operational view';
  end if;
  if not pg_catalog.has_table_privilege('service_role', 'aurassure_internal.station_health', 'select') then
    raise exception 'service_role lost SELECT on the private operational view';
  end if;
end
$permissions$;

\ir ../rollback/20261119120000_aurassure_station_health_distinct_slots.down.sql

set role service_role;
do $rollback$
declare
  v record;
begin
  select * into v from aurassure_internal.station_health where station_id = 46561;
  if v.readings_last_24h <> 86 or v.collection_status <> 'receiving' then
    raise exception 'rollback did not restore the exact prior row-count behavior: % / %', v.readings_last_24h, v.collection_status;
  end if;
  select * into v from aurassure_internal.station_health where station_id = 46562;
  if v.latest_measurement_at <= pg_catalog.now() or v.collection_status <> 'coverage_degraded' then
    raise exception 'rollback did not restore the prior future-timestamp behavior';
  end if;
end
$rollback$;
reset role;

select 'PASS: baseline, distinct slots, future exclusion, empty/stale states, UTC/SP invariance, private-view ACL, idempotency, and rollback' as result;
