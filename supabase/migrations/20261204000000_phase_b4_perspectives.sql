-- B4 perspectives only. Chat 01 approved max 3 entries and max 300 characters.
-- Communication-style storage is explicitly deferred pending Chat 02 format confirmation.
begin;

create table app_private.user_perspectives (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_private.accounts(id) on delete cascade,
  position smallint not null check (position between 1 and 3),
  body text not null check (length(btrim(body)) between 1 and 300),
  visibility text not null default 'private'
    check (visibility in ('discover','connections_only','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,position)
);

create index user_perspectives_owner_index on app_private.user_perspectives(user_id);

create trigger touch_user_perspectives
before update on app_private.user_perspectives
for each row execute function app_private.touch_updated_at();

create trigger immutable_user_perspectives_owner
before update on app_private.user_perspectives
for each row execute function app_private.prevent_user_id_change();

alter table app_private.user_perspectives enable row level security;
alter table app_private.user_perspectives force row level security;
revoke all on app_private.user_perspectives from public, anon, authenticated;
-- No client table grants. No nonowner read function or visibility projection.

create function public.v2_my_perspectives()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.v2_onboarding_identity();
declare v_status text;
begin
  select status into v_status from app_private.accounts where id=v_id;
  if v_status is null or v_status not in ('onboarding','active') then
    raise exception 'Account unavailable' using errcode='42501';
  end if;
  return coalesce(
    (select jsonb_agg(jsonb_build_object(
       'id',p.id,'body',p.body,'visibility',p.visibility,'position',p.position
     ) order by p.position)
     from app_private.user_perspectives p where p.user_id=v_id),
    '[]'::jsonb
  );
end;
$$;
revoke all on function public.v2_my_perspectives() from public, anon, authenticated, service_role;
grant execute on function public.v2_my_perspectives() to authenticated;

create function public.v2_replace_my_perspectives(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public.v2_onboarding_identity();
  v_status text;
  v_item jsonb;
  v_body text;
  v_visibility text;
  v_position smallint := 0;
begin
  select status into v_status from app_private.accounts where id=v_id for update;
  if v_status is null or v_status not in ('onboarding','active') then
    raise exception 'Account unavailable' using errcode='42501';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) > 3 then
    raise exception 'Maximum three perspective entries' using errcode='22023';
  end if;

  -- Validations and writes run in a single transaction. Any exception rolls back
  -- deletion and insertion, so a failed replacement preserves the original set.
  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object'
      or not (v_item ? 'body')
      or exists (
        select 1 from jsonb_object_keys(v_item) as k(key)
        where k.key not in ('body','visibility')
      )
      or jsonb_typeof(v_item->'body') <> 'string'
      or (v_item ? 'visibility' and jsonb_typeof(v_item->'visibility') <> 'string')
    then
      raise exception 'Invalid perspective fields' using errcode='22023';
    end if;

    v_body := btrim(v_item->>'body');
    v_visibility := coalesce(v_item->>'visibility','private');
    if length(v_body) not between 1 and 300
       or v_visibility not in ('discover','connections_only','private') then
      raise exception 'Invalid perspective value' using errcode='22023';
    end if;
  end loop;

  delete from app_private.user_perspectives where user_id=v_id;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_position := v_position + 1;
    insert into app_private.user_perspectives(user_id,position,body,visibility)
      values(v_id,v_position,btrim(v_item->>'body'),
        coalesce(v_item->>'visibility','private'));
  end loop;
  return public.v2_my_perspectives();
end;
$$;
revoke all on function public.v2_replace_my_perspectives(jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.v2_replace_my_perspectives(jsonb) to authenticated;

commit;
