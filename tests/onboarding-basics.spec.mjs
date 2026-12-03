import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  calculateAge, normalizeBasics, validateBasics, adultCutoffISO,
} from "../src/features/onboarding/basics/validation.ts";

const complete = {
  displayName: " Ada ",
  dateOfBirth: "2000-02-29",
  locality: " Austin ",
  region: " Texas ",
  country: " United States ",
};

test("DOB comparison handles 18th birthday exactly, without a restrictive upper age", () => {
  assert.equal(calculateAge("2008-12-03", "2026-12-03"), 18);
  assert.equal(calculateAge("2008-12-04", "2026-12-03"), 17);
  assert.equal(calculateAge("1900-01-01", "2026-12-03"), 126);
  assert.equal(calculateAge("2027-01-01", "2026-12-03"), null);
  assert.equal(calculateAge("2000-02-30", "2026-12-03"), null);
  assert.equal(calculateAge("2000-02-29", "2026-12-03"), 26);
  assert.equal(adultCutoffISO("2026-12-03"), "2008-12-03");
});

test("age validation rejects minors, missing/invalid/future DOB", () => {
  for (const dateOfBirth of ["2009-12-03", "", "2027-03-03", "2001-02-29"]) {
    assert.ok(validateBasics({ ...complete, dateOfBirth }, "2026-12-03").dateOfBirth);
  }
  assert.deepEqual(validateBasics(complete, "2026-12-03"), {});
});

test("display name and general location required, region optional", () => {
  const invalid = validateBasics({ ...complete, displayName: " ", locality: " ", country: "", region: "" }, "2026-12-03");
  assert.ok(invalid.displayName);
  assert.ok(invalid.locality);
  assert.ok(invalid.country);
  assert.equal(invalid.region, undefined);
  assert.ok(validateBasics({ ...complete, displayName: "X".repeat(81) }, "2026-12-03").displayName);
});

test("normalization trims public text but never changes private DOB", () => {
  assert.deepEqual(normalizeBasics(complete), {
    displayName: "Ada",
    dateOfBirth: "2000-02-29",
    locality: "Austin",
    region: "Texas",
    country: "United States",
  });
});

test("Basics preview is development-only and makes no backend or storage calls", () => {
  const page = readFileSync(new URL("../src/app/onboarding/basics/page.tsx", import.meta.url), "utf8");
  const ui = readFileSync(new URL("../src/features/onboarding/basics/basics-form.tsx", import.meta.url), "utf8");
  const preview = readFileSync(new URL("../src/features/onboarding/basics/basics-preview.tsx", import.meta.url), "utf8");
  assert.match(page, /process\.env\.NODE_ENV !== "development"\) notFound\(\)/);
  assert.match(ui, /noValidate/);
  assert.match(ui, /onContinue\(normalized\)/);
  assert.match(ui, /aria-current=/);
  assert.match(preview, /onContinue=\{\(\) => setCompleted\(true\)\}/);
  assert.doesNotMatch(ui + preview, /localStorage|sessionStorage|fetch\(|\/api\/|supabase/);
});
