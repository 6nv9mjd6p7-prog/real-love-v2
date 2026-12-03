import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const origin = process.env.V2_APP_ORIGIN ?? "http://localhost:3000";
const mail = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const email = `v2-auth-${randomUUID()}@example.test`;
const originalPassword = "FoundationOnlyPassword!2026";
const newPassword = "RecoveryOnlyPassword!2026";
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function endpoint(path, { method = "GET", json, form, cookie, originHeader = origin } = {}) {
  const headers = {};
  if (method !== "GET") headers.Origin = originHeader;
  if (cookie) headers.Cookie = cookie;
  let body;
  if (json) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(form).toString();
  }
  return fetch(new URL(path, origin), {
    method, headers, body, redirect: "manual", cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
}

function expectStatus(response, expected, label) {
  assert.equal(response.status, expected, `${label}: unexpected HTTP status`);
  console.log(`PASS: ${label}`);
}

async function mailToken(fragment) {
  // The ephemeral Mailpit inbox contains only this run's test emails.
  for (let attempt = 0; attempt < 24; attempt++) {
    const inboxUrl = new URL("/view/latest.html", mail);
    inboxUrl.searchParams.set("query", `to:${email}`);
    const response = await fetch(inboxUrl, {
      cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const html = await response.text();
      if (html.includes(fragment)) {
        const match = html.match(/token_hash=([a-f0-9]{32,128})/i);
        if (match) return match[1];
      }
    }
    await sleep(500);
  }
  throw Error("Expected temporary email was not captured by local Mailpit");
}

function cookiesFrom(response) {
  const lines = response.headers.getSetCookie();
  const cookies = lines.map(line => line.split(";")[0]);
  assert.ok(cookies.some(cookie => cookie.startsWith("real-love-access=")), "Missing access cookie");
  assert.ok(cookies.some(cookie => cookie.startsWith("real-love-refresh=")), "Missing refresh cookie");
  assert.ok(lines.every(line => /httponly/i.test(line)), "A session cookie is not HttpOnly");
  return cookies.join("; ");
}

async function main() {
  const rejected = await endpoint("/api/auth/register", {
    method: "POST", json: { email, password: originalPassword },
    originHeader: "https://cross-origin.invalid",
  });
  expectStatus(rejected, 403, "cross-origin registration denied");

  const signup = await endpoint("/api/auth/register", {
    method: "POST", json: { email, password: originalPassword },
  });
  expectStatus(signup, 202, "real Supabase signup accepted");
  const signupBody = await signup.text();
  assert.ok(!/access_token|refresh_token/.test(signupBody), "Signup returned sensitive tokens");

  const unverified = await endpoint("/api/auth/login", {
    method: "POST", json: { email, password: originalPassword },
  });
  expectStatus(unverified, 401, "unverified email cannot sign in");

  const confirmationHash = await mailToken("Confirm email");
  const confirmation = await endpoint("/api/auth/confirm", {
    method: "POST", form: { token_hash: confirmationHash, type: "email" },
  });
  expectStatus(confirmation, 303, "confirmation token redeemed by V2 server");
  assert.ok(confirmation.headers.get("location")?.includes("/login"), "Confirmation failed to redirect to login");
  console.log("PASS: email confirmation completes without issuing a browser session");

  const login = await endpoint("/api/auth/login", {
    method: "POST", json: { email, password: originalPassword },
  });
  expectStatus(login, 200, "verified member logged in");
  const sessionCookies = cookiesFrom(login);

  const session = await endpoint("/api/auth/session", { cookie: sessionCookies });
  expectStatus(session, 200, "session validated through Supabase Auth");
  const sessionState = await session.json();
  assert.equal(sessionState.authenticated, true);
  assert.equal(sessionState.accountAccess, "not-verified");
  console.log("PASS: authenticated session is not privileged application access");

  const ownOnboarding = await endpoint("/api/account/onboarding", { cookie: sessionCookies });
  expectStatus(ownOnboarding, 200, "real member can read their own onboarding state");
  assert.equal((await ownOnboarding.json()).status, "onboarding");

  const progress = await endpoint("/api/account/progress", { cookie: sessionCookies });
  expectStatus(progress, 200, "authenticated member can read derived onboarding progress");
  const initialProgress = await progress.json();
  assert.equal(initialProgress.current_step, "identity");
  assert.equal(initialProgress.can_activate, false);
  assert.equal(initialProgress.interests_count, 0);
  assert.equal(initialProgress.topics_count, 0);

  const progressUpdate = await endpoint("/api/account/progress", {
    method: "PATCH", cookie: sessionCookies, json: { step: "interests" },
  });
  expectStatus(progressUpdate, 200, "member can persist resumable onboarding stage");
  assert.equal((await progressUpdate.json()).current_step, "interests");

  const forgedProgress = await endpoint("/api/account/progress", {
    method: "PATCH", cookie: sessionCookies,
    json: { step: "identity", user_id: "00000000-0000-4000-8000-000000000000" },
  });
  expectStatus(forgedProgress, 400, "progress update cannot select another user");

  const invalidProgress = await endpoint("/api/account/progress", {
    method: "PATCH", cookie: sessionCookies, json: { step: "complete" },
  });
  expectStatus(invalidProgress, 400, "invalid progress stage rejected");

  const crossOriginProgress = await endpoint("/api/account/progress", {
    method: "PATCH", cookie: sessionCookies, json: { step: "identity" },
    originHeader: "https://invalid.example",
  });
  expectStatus(crossOriginProgress, 403, "cross-origin progress updates rejected");

  const resumedProgress = await endpoint("/api/account/progress", { cookie: sessionCookies });
  assert.equal((await resumedProgress.json()).current_step, "interests");
  console.log("PASS: progress pointer persists independently of activation eligibility");


  const forgedOwner = await endpoint("/api/account/onboarding", {
    method: "PATCH", cookie: sessionCookies,
    json: { display_name: "Test User", user_id: "00000000-0000-4000-8000-000000000000" },
  });
  expectStatus(forgedOwner, 400, "browser cannot choose a different owner");

  const activationBeforeProfile = await endpoint("/api/account/activate", {
    method: "POST", cookie: sessionCookies,
  });
  expectStatus(activationBeforeProfile, 400, "real member cannot activate incomplete profile");



  const refreshOnly = sessionCookies.split("; ").find(value => value.startsWith("real-love-refresh="));
  assert.ok(refreshOnly, "Missing refresh cookie for session test");
  const refreshed = await endpoint("/api/auth/session", { cookie: refreshOnly });
  expectStatus(refreshed, 200, "expired access session refreshed");
  assert.equal((await refreshed.json()).authenticated, true);
  cookiesFrom(refreshed);
  console.log("PASS: rotated access and refresh cookies remain HttpOnly");

  const signedOut = await endpoint("/api/auth/logout", {
    method: "POST", cookie: sessionCookies,
  });
  expectStatus(signedOut, 200, "logout endpoint returns success");
  assert.ok(signedOut.headers.getSetCookie().filter(line => /real-love-(access|refresh)=/.test(line)).length === 2);
  console.log("PASS: logout clears both session cookies");

  await sleep(1500); // Avoid per-address local email throttling.
  const recovery = await endpoint("/api/auth/password/recover", {
    method: "POST", json: { email },
  });
  expectStatus(recovery, 200, "password recovery requested");
  const recoveryText = await recovery.text();
  assert.ok(recoveryText.includes("If this email has an account"), "Password recovery leaks account existence");

  const recoveryHash = await mailToken("Reset password");
  assert.notEqual(recoveryHash, confirmationHash);
  const invalidReset = await endpoint("/api/auth/password/reset", {
    method: "POST", form: { token_hash: recoveryHash, password: newPassword, confirmation: "mismatch" },
  });
  expectStatus(invalidReset, 303, "mismatched password rejected");
  assert.ok(invalidReset.headers.get("location")?.includes("/reset-password/error"));

  const reset = await endpoint("/api/auth/password/reset", {
    method: "POST", form: { token_hash: recoveryHash, password: newPassword, confirmation: newPassword },
  });
  expectStatus(reset, 303, "password reset applied using one-time token");
  assert.ok(reset.headers.get("location")?.includes("/reset-password/success"));
  assert.ok(reset.headers.getSetCookie().length === 0, "Recovery minted a browser session");

  const oldLogin = await endpoint("/api/auth/login", {
    method: "POST", json: { email, password: originalPassword },
  });
  expectStatus(oldLogin, 401, "old password rejected after reset");
  const newLogin = await endpoint("/api/auth/login", {
    method: "POST", json: { email, password: newPassword },
  });
  expectStatus(newLogin, 200, "new password accepted after reset");
  cookiesFrom(newLogin);
  console.log("PASS: complete disposable Supabase Auth flow");
}

try {
  await main();
} catch (error) {
  // Never print request bodies, passwords, tokens, or mailbox content.
  console.error("FAIL: live auth integration step:", error instanceof Error ? error.message : "unknown error");
  process.exitCode = 1;
}
