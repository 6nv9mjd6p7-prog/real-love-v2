import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("recovery email template sends one-time hash to the V2 reset screen", () => {
  const config = read("supabase/config.toml");
  const template = read("supabase/templates/recovery.html");
  assert.match(config, /\[auth\.email\.template\.recovery\]/);
  assert.match(template, /TokenHash/);
  assert.match(template, /type=recovery/);
  assert.doesNotMatch(template, /ConfirmationURL/);
});

test("recovery request uses Supabase Auth and does not reveal account existence", () => {
  const route = read("src/app/api/auth/password/recover/route.ts");
  assert.match(route, /requireSameOrigin\(request\)/);
  assert.match(route, /requestSchema\.safeParse\(body\)/);
  assert.match(route, /\/auth\/v1\/recover/);
  assert.match(route, /genericMessage/);
  assert.doesNotMatch(route, /service_role|SUPABASE_SECRET/i);
});

test("password reset exchanges recovery token server-side, without setting a session cookie", () => {
  const route = read("src/app/api/auth/password/reset/route.ts");
  assert.match(route, /requireSameOrigin\(request\)/);
  assert.match(route, /password !== confirmation/);
  assert.match(route, /\/auth\/v1\/verify/);
  assert.match(route, /type: "recovery"/);
  assert.match(route, /\/auth\/v1\/user/);
  assert.match(route, /method: "PUT"/);
  assert.doesNotMatch(route, /cookies\.set|service_role|SUPABASE_SECRET/i);
});

test("recovery screens are labeled and provide navigation", () => {
  const request = read("src/app/forgot-password/page.tsx");
  const reset = read("src/app/reset-password/page.tsx");
  assert.match(request, /role="status"/);
  assert.match(request, /htmlFor="recovery-email"/);
  assert.match(reset, /autoComplete="new-password"/);
  assert.match(reset, /name="confirmation"/);
  assert.match(reset, /referrer: "no-referrer"/);
});
