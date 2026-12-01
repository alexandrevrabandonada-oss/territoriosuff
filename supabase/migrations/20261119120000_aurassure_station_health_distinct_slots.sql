-- Local candidate for review; this file was not applied to the hosted project.
-- Coverage is collection-slot presence, not metrological validity or AQI.
create or replace view aurassure_internal.station_health
with (security_invoker = true) as
with known_stations as (
  select * from (values
    (46560, 'UFF / Vila Santa Cecília'),
    (46561, 'IFRJ / Nossa Senhora das Graças'),
    (46562, 'CRIAAD / Vila Mury')
  ) as t(station_id, display_name)
), recent as (
  select
    m.station_id,
    count(distinct pg_catalog.date_bin(
      interval '15 minutes',
      m.measured_at,
      timestamptz '2000-01-01 00:00:00+00'
    )) as readings_last_24h,
    count(distinct pg_catalog.date_bin(
      interval '15 minutes',
      m.measured_at,
      timestamptz '2000-01-01 00:00:00+00'
    )) filter (where m.measured_at > pg_catalog.now() - interval '1 hour') as readings_last_hour
  from public.aurassure_measurements_staging m
  where m.aggregation_period_seconds = 900
    and m.measured_at > pg_catalog.now() - interval '24 hours'
    and m.measured_at <= pg_catalog.now()
  group by m.station_id
)
select
  k.station_id,
  k.display_name,
  pg_catalog.now() as inspected_at,
  latest.latest_measurement_at,
  case when latest.latest_measurement_at is null then null
       else round((extract(epoch from (pg_catalog.now() - latest.latest_measurement_at)) / 60)::numeric, 1)
  end as minutes_since_last_measurement,
  coalesce(r.readings_last_24h, 0::bigint) as readings_last_24h,
  96::integer as expected_15min_slots_in_24h,
  round((least(coalesce(r.readings_last_24h, 0::bigint), 96) * 100.0 / 96)::numeric, 2) as coverage_24h_percent,
  coalesce(r.readings_last_hour, 0::bigint) as readings_last_hour,
  (
    select count(*)
    from aurassure_internal.measurement_gaps g
    where g.station_id = k.station_id
      and g.last_measured_at > pg_catalog.now() - interval '24 hours'
      and g.last_measured_at <= pg_catalog.now()
  ) as detected_gaps_started_24h,
  case
    when latest.latest_measurement_at is null then 'no_measurements'
    when latest.latest_measurement_at < pg_catalog.now() - interval '90 minutes' then 'stale'
    when coalesce(r.readings_last_24h, 0::bigint) < 86 then 'coverage_degraded'
    else 'receiving'
  end as collection_status,
  'technical_data_presence_only_not_air_quality_validation'::text as meaning
from known_stations k
left join lateral (
  select m.measured_at as latest_measurement_at
  from public.aurassure_measurements_staging m
  where m.station_id = k.station_id
    and m.aggregation_period_seconds = 900
    and m.measured_at <= pg_catalog.now()
  order by m.measured_at desc
  limit 1
) latest on true
left join recent r using (station_id);

revoke all on aurassure_internal.station_health from public, anon, authenticated;
grant select on aurassure_internal.station_health to service_role;
