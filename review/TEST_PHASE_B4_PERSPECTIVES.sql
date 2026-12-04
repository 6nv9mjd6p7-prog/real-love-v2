-- Phase B4 perspective authorization and data constraints.
-- Run only on disposable local PostgreSQL after migrations.
\set ON_ERROR_STOP on
begin;
insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
values
('00000000-0000-0000-0000-000000000000','a4000000-0000-4000-8000-000000000001','authenticated','authenticated','b4-a@example.test','',now(),now(),now()),
('00000000-0000-0000-0000-000000000000','b4000000-0000-4000-8000-000000000002','authenticated','authenticated','b4-b@example.test','',now(),now(),now());

set local role anon;
do $$
declare blocked boolean:=false;
begin
  begin perform 1 from app_private.user_perspectives;
  exception when insufficient_privilege then blocked:=true; end;
  if not blocked then raise exception 'Anonymous accessed perspective table'; end if;
  blocked:=false;
  begin perform public.v2_my_perspectives();
  exception when insufficient_privilege then blocked:=true; end;
  if not blocked then raise exception 'Anonymous executed owner RPC'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
do $$
declare p jsonb; rejected boolean:=false;
begin
  p:=public.v2_my_perspectives();
  if p <> '[]'::jsonb then raise exception 'Optional stage not initially empty'; end if;
  begin perform 1 from app_private.user_perspectives;
  exception when insufficient_privilege then rejected:=true; end;
  if not rejected then raise exception 'Authenticated direct table read allowed'; end if;

  p:=public.v2_replace_my_perspectives(jsonb_build_array(
    jsonb_build_object('body',repeat('a',300)),
    jsonb_build_object('body','Perspective two','visibility','discover'),
    jsonb_build_object('body','Perspective three','visibility','connections_only')
  ));
  if jsonb_array_length(p) <> 3 then raise exception 'Three entries should be accepted'; end if;
  if p->0->>'visibility' <> 'private' then
    raise exception 'Private-by-default violated'; end if;
  if length(p->0->>'body') <> 300 then raise exception '300 chars rejected'; end if;

  rejected:=false;
  begin
    perform public.v2_replace_my_perspectives(jsonb_build_array(
      jsonb_build_object('body','one'),jsonb_build_object('body','two'),
      jsonb_build_object('body','three'),jsonb_build_object('body','four')));
  exception when invalid_parameter_value then rejected:=true; end;
  if not rejected then raise exception 'Fourth perspective accepted'; end if;

  rejected:=false;
  begin
    perform public.v2_replace_my_perspectives(jsonb_build_array(
      jsonb_build_object('body',repeat('x',301))));
  exception when invalid_parameter_value then rejected:=true; end;
  if not rejected then raise exception '301 chars accepted'; end if;

  rejected:=false;
  begin perform public.v2_replace_my_perspectives(jsonb_build_array(
    jsonb_build_object('body','Bad visibility','visibility','everyone')));
  exception when invalid_parameter_value then rejected:=true; end;
  if not rejected then raise exception 'Unknown visibility accepted'; end if;

  rejected:=false;
  begin perform public.v2_replace_my_perspectives(jsonb_build_array(
    jsonb_build_object('body','Extra key','user_id','b4000000-0000-4000-8000-000000000002')));
  exception when invalid_parameter_value then rejected:=true; end;
  if not rejected then raise exception 'Client-supplied user ID accepted'; end if;

  p:=public.v2_my_perspectives();
  if jsonb_array_length(p) <> 3 or length(p->0->>'body') <> 300 then
    raise exception 'Rejected replacement modified prior entries'; end if;
end $$;

select set_config('request.jwt.claim.sub','b4000000-0000-4000-8000-000000000002',true);
do $$
declare p jsonb;
begin
  p:=public.v2_my_perspectives();
  if p <> '[]'::jsonb then raise exception 'B could see A perspectives'; end if;
  p:=public.v2_replace_my_perspectives(jsonb_build_array(
    jsonb_build_object('body','Only user B knows this')));
  if jsonb_array_length(p)<>1 or p->0->>'visibility'<>'private' then
    raise exception 'User B separate private content failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
do $$
declare p jsonb;
begin
  p:=public.v2_my_perspectives();
  if jsonb_array_length(p)<>3 or p->0->>'body'= 'Only user B knows this' then
    raise exception 'User B overwritten User A data'; end if;
  p:=public.v2_replace_my_perspectives('[]'::jsonb);
  if p <> '[]'::jsonb then raise exception 'Optional stage cannot be skipped'; end if;
end $$;

reset role;
update app_private.accounts set status='restricted'
where id='b4000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','b4000000-0000-4000-8000-000000000002',true);
do $$
declare blocked boolean:=false;
begin
  begin perform public.v2_my_perspectives();
  exception when insufficient_privilege then blocked:=true; end;
  if not blocked then raise exception 'Restricted user read perspectives'; end if;
  blocked:=false;
  begin perform public.v2_replace_my_perspectives(jsonb_build_array(jsonb_build_object('body','blocked')));
  exception when insufficient_privilege then blocked:=true; end;
  if not blocked then raise exception 'Restricted user wrote perspectives'; end if;
end $$;
rollback;
\echo 'PASS: B4 perspectives 3x300, private default, atomic replacement, A/B isolation and restrictions'
