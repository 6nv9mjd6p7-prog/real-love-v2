import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const load = name => readFileSync(new URL("../"+name, import.meta.url),"utf8");

test("B2 catalog contains sourced, coarse general-area entries",()=>{
  const migration=load("supabase/migrations/20261203020000_phase_b2_curated_general_locations.sql");
  assert.match(migration,/Natural Earth populated places/);
  assert.match(migration,/Pinned source Git blob SHA/);
  assert.match(migration,/reference_latitude,reference_longitude,resolution_status/);
  assert.match(migration,/on conflict \(country_code,region,locality\) do nothing/);
  assert.match(migration,/\('US','Texas','Austin',30\.269,-97\.745,'resolved'\)/);
  assert.match(migration,/\('NG','Lagos','Lagos',6\.445,3\.390,'resolved'\)/);
  assert.doesNotMatch(migration,/insert into public\.country_eligibility/i);
  assert.doesNotMatch(migration,/grant |alter table/i);
});

test("B2 catalog is verified by real database and API integration checks",()=>{
  const sql=load("review/TEST_PHASE_B2_CATALOG.sql");
  const workflow=load(".github/workflows/phase-a-step4.yml");
  const live=load("scripts/verify-account-isolation-live.mjs");
  assert.match(sql,/loc_count < 2400/);
  assert.match(sql,/reference_latitude <> round\(reference_latitude,3\)/);
  assert.match(sql,/Anonymous direct access to catalog table allowed/);
  assert.match(sql,/Authenticated direct access to catalog table allowed/);
  assert.match(workflow,/TEST_PHASE_B2_CATALOG\.sql/);
  assert.match(live,/Location reference leaked/);
});
