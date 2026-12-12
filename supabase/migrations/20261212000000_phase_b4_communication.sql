-- UX-17. One optional, owner-only group. No discovery projection.
begin;
create table app_private.user_communication_style (
  user_id uuid primary key references app_private.accounts(id) on delete cascade,
  choices text[] not null check (
    array_ndims(choices) = 1 and cardinality(choices) between 1 and 6
    and array_position(choices, null) is null and choices <@ array[
      'I prefer direct, specific questions.',
      'I may need time to think before responding.',
      'Ask before offering advice.',
      'Ask what I mean when something is unclear.',
      'Say what you mean rather than relying on hints.',
      'I prefer discussing one topic at a time.'
    ]::text[]
  ),
  visibility text not null default 'private'
    check (visibility in ('private','connections_only','discover')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table app_private.user_communication_style enable row level security;
alter table app_private.user_communication_style force row level security;
revoke all on app_private.user_communication_style from public, anon, authenticated, service_role;

create trigger touch_communication before update on app_private.user_communication_style
for each row execute function app_private.touch_updated_at();
create trigger keep_communication_owner before update on app_private.user_communication_style
for each row execute function app_private.prevent_user_id_change();

create function public.v2_my_communication()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.v2_onboarding_identity();
begin
  perform 1 from app_private.accounts where id=v_id and status in ('onboarding','active') for share;
  if not found then raise exception 'Account unavailable' using errcode='42501'; end if;
  return coalesce((select jsonb_build_object('choices',c.choices,'visibility',c.visibility)
    from app_private.user_communication_style c where c.user_id=v_id),
    '{"choices":[],"visibility":"private"}'::jsonb);
end;
$$;
revoke all on function public.v2_my_communication() from public, anon, authenticated, service_role;
grant execute on function public.v2_my_communication() to authenticated;

create function public.v2_replace_my_communication(p_choices text[], p_visibility text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.v2_onboarding_identity();
begin
  perform 1 from app_private.accounts where id=v_id and status in ('onboarding','active') for update;
  if not found then raise exception 'Account unavailable' using errcode='42501'; end if;
  if p_choices is null or cardinality(p_choices)>6 or array_ndims(p_choices)>1
    or cardinality(p_choices) <> (select count(distinct value) from unnest(p_choices) as t(value))
    or (p_visibility is not null and p_visibility not in ('private','connections_only','discover')) then
    raise exception 'Invalid preferences' using errcode='22023';
  end if;
  if cardinality(p_choices)=0 then
    delete from app_private.user_communication_style where user_id=v_id;
  else
    insert into app_private.user_communication_style as current_style(user_id,choices,visibility)
      values(v_id,p_choices,coalesce(p_visibility,'private'))
      on conflict(user_id) do update set choices=excluded.choices,
      visibility=coalesce(p_visibility,current_style.visibility);
  end if;
  return public.v2_my_communication();
exception when check_violation then
  raise exception 'Invalid preferences' using errcode='22023';
end;
$$;
revoke all on function public.v2_replace_my_communication(text[],text) from public, anon, authenticated, service_role;
grant execute on function public.v2_replace_my_communication(text[],text) to authenticated;
commit;
