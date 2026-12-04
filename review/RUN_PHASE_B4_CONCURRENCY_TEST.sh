#!/usr/bin/env bash
set -euo pipefail
: "${LOCAL_DATABASE_URL:?Use only the disposable CI PostgreSQL instance}"
UUID="a5000000-0000-4000-8000-000000000001"
EMAIL="b4-concurrency@example.test"

psql -X -q -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" <<'SQL'
insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
values ('00000000-0000-0000-0000-000000000000',
'a5000000-0000-4000-8000-000000000001','authenticated','authenticated',
'b4-concurrency@example.test','',now(),now(),now());
SQL

# First transaction obtains account row lock and keeps it until commit.
psql -X -q -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" > /tmp/real-love-b4-first.log 2>&1 <<'SQL' &
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000001',true);
select public.v2_replace_my_perspectives('[{"body":"First writer"},{"body":"First writer second"}]'::jsonb);
select pg_sleep(2);
commit;
SQL
first_pid=$!
# Start session B only after A has completed its first replacement and holds
# the account-row lock during pg_sleep. Avoid timing assumptions in CI runners.
for attempt in $(seq 1 30); do
  if grep -q 'First writer second' /tmp/real-love-b4-first.log; then break; fi
  sleep 0.1
done
if ! grep -q 'First writer second' /tmp/real-love-b4-first.log; then
  wait "$first_pid" || true
  echo "FAIL: first writer did not acquire the account lock"
  exit 1
fi

# Second real PostgreSQL session must wait for the first account lock,
# then replace the entire set. The final set cannot interleave records.
if ! psql -X -q -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" > /tmp/real-love-b4-second.log 2>&1 <<'SQL'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000001',true);
select public.v2_replace_my_perspectives('[{"body":"Second writer","visibility":"private"}]'::jsonb);
commit;
SQL
then
  wait "$first_pid" || true
  echo "FAIL: second perspective writer failed"
  exit 1
fi
if ! wait "$first_pid"; then
  echo "FAIL: first perspective writer failed"
  exit 1
fi

result="$(psql -X -At -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -c "select count(*)::text || '|' || min(body) from app_private.user_perspectives where user_id='$UUID'")"
if [[ "$result" != '1|Second writer' ]]; then
  echo "FAIL: perspective replacement was not serialized atomically"
  exit 1
fi
psql -X -q -v ON_ERROR_STOP=1 "$LOCAL_DATABASE_URL" -c "delete from auth.users where id='$UUID'"
echo "PASS: concurrent B4 perspective replacements serialized by account locking"
