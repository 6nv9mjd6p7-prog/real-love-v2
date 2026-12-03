-- Runnable only on the fresh, disposable GitHub Actions PostgreSQL instance.
\set ON_ERROR_STOP on
begin;
insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
values
('00000000-0000-0000-0000-000000000000','a3000000-0000-4000-8000-000000000001','authenticated','authenticated','step5-a@example.test','',now(),now(),now()),
('00000000-0000-0000-0000-000000000000','b3000000-0000-4000-8000-000000000002','authenticated','authenticated','step5-b@example.test','',now(),now(),now());
insert into public.country_eligibility(country_code,registration_enabled,discovery_enabled)
values ('US',true,true)
on conflict(country_code) do update set registration_enabled=true;
insert into public.general_locations(country_code,region,locality,reference_latitude,reference_longitude,resolution_status)
values ('US','TX','Step 5 Fixture',30.267,-97.743,'resolved')
on conflict(country_code,region,locality) do nothing;
insert into public.interests(slug,label) values
('step5-interest-one','Step 5 Interest One'),('step5-interest-two','Step 5 Interest Two'),
('step5-interest-three','Step 5 Interest Three');
insert into public.topics(slug,label) values ('step5-topic-one','Step 5 Topic One');

select id as loc_id from public.general_locations where locality='Step 5 Fixture' \gset
select id as interest_1 from public.interests where slug='step5-interest-one' \gset
select id as interest_2 from public.interests where slug='step5-interest-two' \gset
select id as interest_3 from public.interests where slug='step5-interest-three' \gset
select id as topic_1 from public.topics where slug='step5-topic-one' \gset

set local role authenticated;
select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000001',true);

do $$
declare p jsonb;
begin
  p := public.v2_my_onboarding_progress();
  if p->>'current_step' <> 'identity' or (p->>'can_activate')::boolean then
    raise exception 'B1 initial progress not correctly derived'; end if;
end $$;
select public.v2_set_my_onboarding_step('interests');
do $$
declare p jsonb; denied boolean := false;
begin
  p:=public.v2_my_onboarding_progress();
  if p->>'current_step' <> 'interests' then raise exception 'Progress pointer not persisted'; end if;
  begin perform public.v2_set_my_onboarding_step('invalid');
  exception when invalid_parameter_value then denied:=true; end;
  if not denied then raise exception 'Invalid stage accepted'; end if;
end $$;

do $$
declare s jsonb; denied boolean := false;
begin
  s := public.v2_my_onboarding();
  if s->>'status' <> 'onboarding' then raise exception 'Account bootstrap failed'; end if;
  begin perform 1 from app_private.profile_private;
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'Private schema accessible'; end if;
  denied := false;
  begin perform public.v2_activate_my_onboarding();
  exception when others then denied := true; end;
  if not denied then raise exception 'Incomplete account activated'; end if;
end $$;

select public.v2_save_my_onboarding(
  p_display_name=>'Step 5 Owner A',p_date_of_birth=>date '2000-01-01',
  p_location_id=>:loc_id,
  p_interest_ids=>array[:interest_1,:interest_2]::bigint[],
  p_topic_ids=>array[:topic_1]::bigint[]
);
do $$
declare denied boolean := false;
begin
  begin perform public.v2_activate_my_onboarding();
  exception when others then denied := true; end;
  if not denied then raise exception 'Two interests activated'; end if;
end $$;
select public.v2_save_my_onboarding(p_interest_ids=>array[:interest_1,:interest_2,:interest_3]::bigint[]);
select public.v2_activate_my_onboarding();

do $$
declare p jsonb; denied boolean := false;
begin
  p := public.v2_my_onboarding_progress();
  if p->>'status' <> 'active' or p->>'current_step' <> 'interests'
    or (p->>'can_activate')::boolean then
    raise exception 'B1 active account progress inconsistent'; end if;
  begin perform public.v2_set_my_onboarding_step('identity');
  exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'Active account changed onboarding progress'; end if;
end $$;

do $$
declare s jsonb; denied boolean := false;
begin
  s := public.v2_my_onboarding();
  if s->>'status' <> 'active' or s->>'date_of_birth' <> '2000-01-01' then
    raise exception 'Owner A did not activate'; end if;
  begin perform public.v2_save_my_onboarding(p_display_name=>'Invalid active edit');
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'Active onboarding edit accepted'; end if;
end $$;

select set_config('request.jwt.claim.sub','b3000000-0000-4000-8000-000000000002',true);
do $$
declare s jsonb;
begin
  s := public.v2_my_onboarding();
  if s->>'status' <> 'onboarding' or s->>'date_of_birth' is not null or s->>'display_name' is not null then
    raise exception 'User B could view User A private data'; end if;
end $$;
reset role;
update app_private.accounts set status='restricted' where id='b3000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
declare denied boolean := false;
begin
  begin perform public.v2_my_onboarding();
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'Restricted account read succeeded'; end if;
  denied := false;
  begin perform public.v2_save_my_onboarding(p_display_name=>'Not authorized');
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'Restricted account mutation succeeded'; end if;
end $$;
rollback;
\echo 'PASS: Step 5 owner-only onboarding, activation, isolation and restriction assertions'
