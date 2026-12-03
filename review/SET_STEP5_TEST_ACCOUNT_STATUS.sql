-- Only the temporary verification runner invokes this SQL.
\set ON_ERROR_STOP on
update app_private.accounts
set status=:'status'
where id=(select id from auth.users where email=:'email');
\if :{?expected_id}
\endif
