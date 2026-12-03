import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(new URL("../"+file, import.meta.url), "utf8");

test("B1 progress uses owner identity and existing status-locked account row",()=>{
  const migration = read("supabase/migrations/20261203010000_phase_b1_onboarding_progress.sql");
  assert.match(migration,/v2_onboarding_identity\(\)/);
  assert.match(migration,/where id=v_id for update/);
  assert.match(migration,/v_status is distinct from 'onboarding'/);
  assert.match(migration,/count\(\*\) into v_interests/);
  assert.match(migration,/count\(\*\) into v_topics/);
  assert.match(migration,/v_interests >= 3 and v_topics >= 1 and v_country/);
  assert.doesNotMatch(migration,/grant (select|insert|update|delete) on/i);
});

test("B1 progress writes are limited to approved steps and are origin checked",()=>{
  const route=read("src/app/api/account/progress/route.ts");
  assert.match(route,/z\.enum\(\["identity", "interests", "perspectives", "communication"\]\)/);
  assert.match(route,/\.strict\(\)/);
  assert.match(route,/validAccountWrite\(request\)/);
  assert.match(route,/v2_set_my_onboarding_step/);
  assert.doesNotMatch(route,/user_id:|p_user_id/);
});

test("B1 RPC is not accessible to anonymous callers",()=>{
  const migration=read("supabase/migrations/20261203010000_phase_b1_onboarding_progress.sql");
  assert.match(migration,/revoke all on function public\.v2_my_onboarding_progress\(\) from public, anon/);
  assert.match(migration,/grant execute on function public\.v2_my_onboarding_progress\(\) to authenticated/);
  assert.match(migration,/grant execute on function public\.v2_set_my_onboarding_step\(text\) to authenticated/);
});

test("B1 has real database and genuine-session regression coverage",()=>{
  const db=read("review/TEST_STEP5_ONBOARDING_RPCS.sql");
  const live=read("scripts/verify-account-isolation-live.mjs");
  const auth=read("scripts/verify-auth-live.mjs");
  assert.match(db,/B1 initial progress not correctly derived/);
  assert.match(db,/Active account changed onboarding progress/);
  assert.match(live,/User B reads independent progress/);
  assert.match(live,/active member cannot rewrite onboarding step/);
  assert.match(auth,/cross-origin progress updates rejected/);
});
