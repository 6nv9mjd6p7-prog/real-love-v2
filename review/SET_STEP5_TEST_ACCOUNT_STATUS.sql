-- Disposable CI database only; status is a fixed test literal.
\set ON_ERROR_STOP on
update app_private.accounts
set status=:'status'
where id=(select id from auth.users where email=:'email');
