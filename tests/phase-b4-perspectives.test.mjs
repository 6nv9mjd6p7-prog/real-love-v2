import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("B4 database enforces max three perspectives and max 300 characters", () => {
  const sql = read("supabase/migrations/20261204000000_phase_b4_perspectives.sql");
  assert.match(sql, /position between 1 and 3/);
  assert.match(sql, /length\(btrim\(body\)\) between 1 and 300/);
  assert.match(sql, /jsonb_array_length\(p_items\) > 3/);
  assert.match(sql, /length\(v_body\) not between 1 and 300/);
  assert.match(sql, /visibility text not null default 'private'/);
  assert.match(sql, /'discover','connections_only','private'/);
  assert.match(sql, /alter table app_private\.user_perspectives force row level security/);
  assert.match(sql, /where id=v_id for update/);
  assert.doesNotMatch(sql, /grant (select|insert|update|delete) on app_private/i);
  assert.doesNotMatch(sql, /communication_style|communication_preferences/);
});

test("B4 API uses strict validation, same origin, and owner-only RPC", () => {
  const route=read("src/app/api/account/perspectives/route.ts");
  const rpc=read("src/lib/auth/account-rpc.ts");
  assert.match(route, /max\(300\)/);
  assert.match(route, /max\(3\)/);
  assert.match(route, /\.strict\(\)/);
  assert.match(route, /validAccountWrite\(request\)/);
  assert.match(route, /v2_replace_my_perspectives/);
  assert.match(rpc, /v2_my_perspectives/);
  assert.match(rpc, /v2_replace_my_perspectives/);
  assert.doesNotMatch(route, /user_id|p_user_id/);
});

test("B4 positive and negative real runtime test coverage is registered", () => {
  const sql=read("review/TEST_PHASE_B4_PERSPECTIVES.sql");
  const concurrent=read("review/RUN_PHASE_B4_CONCURRENCY_TEST.sh");
  const live=read("scripts/verify-account-isolation-live.mjs");
  const workflow=read(".github/workflows/phase-a-step4.yml");
  for(const marker of [
    "Three entries should be accepted","Fourth perspective accepted",
    "301 chars accepted","Private-by-default violated","B could see A perspectives",
    "Restricted user read perspectives","Optional stage cannot be skipped",
  ]) assert.ok(sql.includes(marker),marker);
  assert.match(concurrent,/pg_sleep\(2\)/);
  assert.match(concurrent,/Second writer/);
  assert.match(live,/four perspectives rejected/);
  assert.match(live,/301 characters rejected/);
  assert.match(live,/forged owner rejected/);
  assert.match(live,/B4 private defaults/);
  assert.match(workflow,/TEST_PHASE_B4_PERSPECTIVES\.sql/);
  assert.match(workflow,/RUN_PHASE_B4_CONCURRENCY_TEST\.sh/);
});
