-- Real PostgreSQL verification of trusted, non-user B2 general location catalog.
\set ON_ERROR_STOP on
begin;
do $$
declare
  loc_count integer;
  country_count integer;
  disallowed integer;
  disabled_countries integer;
begin
  select count(*),count(distinct country_code) into loc_count,country_count
  from public.general_locations;
  if loc_count < 2400 or country_count < 200 then
    raise exception 'Natural Earth curated catalog missing: % entries in % countries',loc_count,country_count;
  end if;

  if not exists (
    select 1 from public.general_locations
    where country_code='US' and region='Texas' and locality='Austin'
      and resolution_status='resolved'
  ) or not exists (
    select 1 from public.general_locations
    where country_code='NG' and locality='Lagos'
      and resolution_status='resolved'
  ) then
    raise exception 'Required source samples missing';
  end if;

  select count(*) into disallowed
  from public.general_locations
  where resolution_status <> 'resolved'
     or reference_latitude is null or reference_longitude is null
     or reference_latitude <> round(reference_latitude,3)
     or reference_longitude <> round(reference_longitude,3);
  if disallowed <> 0 then raise exception 'Location reference precision or status invalid'; end if;

  select count(*) into disabled_countries from public.country_eligibility;
  if disabled_countries <> 0 then
    raise exception 'B2 source migration unexpectedly enabled registration countries';
  end if;
end $$;

set local role anon;
do $$
declare blocked boolean:=false;
begin
  begin perform 1 from public.general_locations;
  exception when insufficient_privilege then blocked:=true; end;
  if not blocked then raise exception 'Anonymous direct access to catalog table allowed'; end if;
end $$;

set local role authenticated;
do $$
declare blocked boolean:=false;
begin
  begin perform 1 from public.general_locations;
  exception when insufficient_privilege then blocked:=true; end;
  if not blocked then raise exception 'Authenticated direct access to catalog table allowed'; end if;
end $$;
rollback;
\echo 'PASS: B2 curated localities, approximate points and private catalog grants'
