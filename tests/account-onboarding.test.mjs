import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("private data is accessed only through owner-scoped onboarding RPCs", () => {
  const sql=read("supabase/migrations/20261203000000_phase_a_step5_onboarding_rpc.sql");
  assert.match(sql,/auth\.uid\(\)/);
  assert.match(sql,/email_confirmed_at is not null/);
  assert.match(sql,/where id=v_id for update/);
  assert.match(sql,/app_private\.complete_onboarding\(v_id\)/);
  assert.match(sql,/grant execute on function public\.v2_my_onboarding\(\) to authenticated/);
  assert.doesNotMatch(sql,/grant (select|insert|update|delete) on /i);
  assert.doesNotMatch(sql,/grant execute on function .* to anon/i);
});

test("account APIs never accept a user ID for ownership selection", () => {
  const rpc=read("src/lib/auth/account-rpc.ts");
  const patch=read("src/app/api/account/onboarding/route.ts");
  const activate=read("src/app/api/account/activate/route.ts");
  assert.match(rpc,/\/auth\/v1\/user/);
  assert.match(rpc,/Authorization: `Bearer \$\{token\}`/);
  assert.match(rpc,/\/rest\/v1\/rpc\//);
  assert.match(patch,/\.strict\(\)/);
  assert.match(patch,/validAccountWrite\(request\)/);
  assert.doesNotMatch(patch, /p_user_id|user_id:/);
  assert.match(activate,/validAccountWrite\(request\)/);
});

test("account operations remain noncacheable and return no raw backend error",()=>{
  const rpc=read("src/lib/auth/account-rpc.ts");
  assert.match(rpc,/headers: authHeaders/);
  assert.match(rpc,/Account information is incomplete or invalid/);
  assert.doesNotMatch(rpc,/result\.text\(\)/);
});
