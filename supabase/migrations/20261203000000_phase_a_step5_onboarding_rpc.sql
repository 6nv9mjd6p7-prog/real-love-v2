-- Step 5: narrowly scoped authenticated onboarding RPCs.
-- Keeps all 11 foundation tables default-deny; no direct table grants are added.
-- Intentional SECURITY DEFINER boundary: every operation derives owner from auth.uid(),
-- checks verified identity and account status, and locks the owner's account row.
begin;

create function public.v2_onboarding_identity()
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := (select auth.uid());
begin
  if v_id is null or not exists (
    select 1 from auth.users u
    where u.id = v_id and u.email_confirmed_at is not null
  ) then
    raise exception 'Verified authentication required' using errcode = '42501';
  end if;
  return v_id;
end;
$$;
revoke all on function public.v2_onboarding_identity() from public, anon, authenticated, service_role;

create function public.v2_my_onboarding()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_status text;
  v_step text;
  v_result jsonb;
begin
  v_id := public.v2_onboarding_identity();
  select a.status, a.onboarding_step into v_status, v_step
    from app_private.accounts a where a.id = v_id;
  if v_status is null or v_status not in ('onboarding','active') then
    raise exception 'Account unavailable' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'status', v_status,
    'onboarding_step', v_step,
    'display_name', p.display_name,
    'bio', p.bio,
    'location_id', p.location_id,
    'date_of_birth', pp.date_of_birth,
    'interest_ids', coalesce((select jsonb_agg(ui.interest_id order by ui.interest_id)
      from public.user_interests ui where ui.user_id=v_id), '[]'::jsonb),
    'topic_ids', coalesce((select jsonb_agg(ut.topic_id order by ut.topic_id)
      from public.user_topics ut where ut.user_id=v_id), '[]'::jsonb)
  ) into v_result from app_private.accounts a
    left join public.profiles p on p.user_id=a.id
    left join app_private.profile_private pp on pp.user_id=a.id
    where a.id=v_id;
  return v_result;
end;
$$;
revoke all on function public.v2_my_onboarding() from public, anon, authenticated, service_role;
grant execute on function public.v2_my_onboarding() to authenticated;

create function public.v2_onboarding_catalog()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_status text;
begin
  v_id := public.v2_onboarding_identity();
  select status into v_status from app_private.accounts where id=v_id;
  if v_status is null or v_status not in ('onboarding','active') then
    raise exception 'Account unavailable' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'interests', coalesce((select jsonb_agg(jsonb_build_object('id',id,'slug',slug,'label',label) order by label)
      from public.interests where active), '[]'::jsonb),
    'topics', coalesce((select jsonb_agg(jsonb_build_object('id',id,'slug',slug,'label',label) order by label)
      from public.topics where active), '[]'::jsonb),
    'locations', coalesce((select jsonb_agg(jsonb_build_object('id',gl.id,'country_code',gl.country_code,
       'region',gl.region,'locality',gl.locality) order by gl.id)
       from public.general_locations gl
       join public.country_eligibility ce on ce.country_code=gl.country_code
       where gl.resolution_status='resolved' and ce.registration_enabled and ce.effective_at <= now()
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.v2_onboarding_catalog() from public, anon, authenticated, service_role;
grant execute on function public.v2_onboarding_catalog() to authenticated;

create function public.v2_save_my_onboarding(
  p_display_name text default null,
  p_date_of_birth date default null,
  p_location_id bigint default null,
  p_interest_ids bigint[] default null,
  p_topic_ids bigint[] default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_status text;
begin
  v_id := public.v2_onboarding_identity();
  select status into v_status from app_private.accounts
    where id=v_id for update;
  if v_status is distinct from 'onboarding' then
    raise exception 'Onboarding changes not permitted' using errcode = '42501';
  end if;
  if p_display_name is not null then
    if length(btrim(p_display_name)) not between 1 and 80 then
      raise exception 'Invalid display name' using errcode = '22023';
    end if;
    insert into public.profiles(user_id,display_name) values (v_id,btrim(p_display_name))
      on conflict (user_id) do update set display_name=excluded.display_name;
  end if;
  if p_date_of_birth is not null then
    if p_date_of_birth > (current_date - interval '18 years')::date
      or p_date_of_birth < date '1900-01-01' then
      raise exception 'Invalid adult date of birth' using errcode = '22023';
    end if;
    insert into app_private.profile_private(user_id,date_of_birth)
      values (v_id,p_date_of_birth)
      on conflict (user_id) do update set date_of_birth=excluded.date_of_birth;
  end if;
  if p_location_id is not null then
    if not exists (select 1 from public.general_locations where id=p_location_id
       and resolution_status='resolved' and reference_latitude is not null
       and reference_longitude is not null) then
      raise exception 'Location must be resolved' using errcode = '22023';
    end if;
    if not exists (select 1 from public.profiles where user_id=v_id) then
      raise exception 'Display name required before location' using errcode = '22023';
    end if;
    update public.profiles set location_id=p_location_id where user_id=v_id;
  end if;
  if p_interest_ids is not null then
    if array_length(p_interest_ids,1) > 1000 or array_position(p_interest_ids,null) is not null
      or exists (select 1 from unnest(p_interest_ids) i
        left join public.interests c on c.id=i and c.active where c.id is null) then
      raise exception 'Invalid interest selection' using errcode = '22023';
    end if;
    delete from public.user_interests where user_id=v_id;
    insert into public.user_interests(user_id,interest_id)
      select v_id, x from (select distinct unnest(p_interest_ids) as x) s;
  end if;
  if p_topic_ids is not null then
    if array_length(p_topic_ids,1) > 1000 or array_position(p_topic_ids,null) is not null
      or exists (select 1 from unnest(p_topic_ids) t
        left join public.topics c on c.id=t and c.active where c.id is null) then
      raise exception 'Invalid topic selection' using errcode = '22023';
    end if;
    delete from public.user_topics where user_id=v_id;
    insert into public.user_topics(user_id,topic_id)
      select v_id, x from (select distinct unnest(p_topic_ids) as x) s;
  end if;
  return public.v2_my_onboarding();
end;
$$;
revoke all on function public.v2_save_my_onboarding(text,date,bigint,bigint[],bigint[])
  from public, anon, authenticated, service_role;
grant execute on function public.v2_save_my_onboarding(text,date,bigint,bigint[],bigint[])
  to authenticated;

create function public.v2_activate_my_onboarding()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_status text;
begin
  v_id := public.v2_onboarding_identity();
  select status into v_status from app_private.accounts where id=v_id for update;
  if v_status is distinct from 'onboarding' then
    raise exception 'Account cannot activate' using errcode = '42501';
  end if;
  -- The approved function and trigger check age, profile, location,
  -- country, >=3 active interests, >=1 active topic transactionally.
  perform app_private.complete_onboarding(v_id);
  return jsonb_build_object('status','active');
end;
$$;
revoke all on function public.v2_activate_my_onboarding()
  from public, anon, authenticated, service_role;
grant execute on function public.v2_activate_my_onboarding() to authenticated;

commit;
