-- Phase B1–B3: server-derived eligibility and owner-scoped onboarding progress.
-- Uses existing accounts.onboarding_step; no new tables, grants or client privileges.
begin;

create function public.v2_my_onboarding_progress()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public.v2_onboarding_identity();
  v_status text;
  v_step text;
  v_basics boolean;
  v_country boolean;
  v_interests integer;
  v_topics integer;
begin
  select a.status, a.onboarding_step,
    (
      p.user_id is not null
      and length(btrim(p.display_name)) between 1 and 80
      and pp.date_of_birth is not null
      and pp.date_of_birth <= (current_date - interval '18 years')::date
      and gl.id is not null
      and gl.resolution_status = 'resolved'
      and gl.reference_latitude is not null and gl.reference_longitude is not null
    ),
    coalesce(ce.registration_enabled and ce.effective_at <= now(), false)
  into v_status, v_step, v_basics, v_country
  from app_private.accounts a
    left join public.profiles p on p.user_id=a.id
    left join app_private.profile_private pp on pp.user_id=a.id
    left join public.general_locations gl on gl.id=p.location_id
    left join public.country_eligibility ce on ce.country_code=gl.country_code
  where a.id = v_id;

  if v_status is null or v_status not in ('onboarding','active') then
    raise exception 'Account unavailable' using errcode='42501';
  end if;

  select count(*) into v_interests
  from public.user_interests ui
  join public.interests i on i.id=ui.interest_id and i.active
  where ui.user_id=v_id;

  select count(*) into v_topics
  from public.user_topics ut
  join public.topics t on t.id=ut.topic_id and t.active
  where ut.user_id=v_id;

  return jsonb_build_object(
    'status',v_status,
    'current_step',v_step,
    'basics_complete',coalesce(v_basics,false),
    'interests_count',v_interests,
    'topics_count',v_topics,
    'interests_complete',v_interests >= 3,
    'topics_complete',v_topics >= 1,
    'registration_country_eligible',v_country,
    'can_activate',v_status='onboarding' and coalesce(v_basics,false)
      and v_interests >= 3 and v_topics >= 1 and v_country
  );
end;
$$;
revoke all on function public.v2_my_onboarding_progress() from public, anon, authenticated, service_role;
grant execute on function public.v2_my_onboarding_progress() to authenticated;

create function public.v2_set_my_onboarding_step(p_step text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.v2_onboarding_identity(); v_status text;
begin
  if p_step is null or p_step not in ('identity','interests','perspectives','communication') then
    raise exception 'Invalid onboarding stage' using errcode='22023';
  end if;
  select status into v_status from app_private.accounts
    where id=v_id for update;
  if v_status is distinct from 'onboarding' then
    raise exception 'Onboarding changes not permitted' using errcode='42501';
  end if;
  update app_private.accounts set onboarding_step=p_step where id=v_id;
  return public.v2_my_onboarding_progress();
end;
$$;
revoke all on function public.v2_set_my_onboarding_step(text)
  from public, anon, authenticated, service_role;
grant execute on function public.v2_set_my_onboarding_step(text) to authenticated;

commit;
