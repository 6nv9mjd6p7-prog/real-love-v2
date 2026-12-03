# Real Love V2 — Phase B1–B3 frontend/backend handoff

Status: implementation in source; fresh GitHub Actions verification REQUIRED before acceptance.
Authority: Chat 01 approved B1–B3 with curated trusted locations, derived eligibility and a separate resumable progress pointer.
Backend owner: Chat 03. Frontend owner: Chat 05. No optional perspective or communication storage has been created.

## Four approved screen identifiers
- `identity` — Basics (display name, DOB, trusted general location)
- `interests` — Interests & Topics
- `perspectives` — Optional perspectives (skip allowed; data not implemented)
- `communication` — Optional communication preferences (skip allowed; data not implemented)

These stage identifiers are UX progress only. They are not activation eligibility.

## New Phase B1 progress endpoints

`GET /api/account/progress`

Returns a server-derived object:
```json
{
  "status": "onboarding",
  "current_step": "identity",
  "basics_complete": false,
  "interests_count": 0,
  "topics_count": 0,
  "interests_complete": false,
  "topics_complete": false,
  "registration_country_eligible": false,
  "can_activate": false
}
```

`PATCH /api/account/progress` with `{"step":"interests"}` updates the resumable pointer.
Only the four identifiers listed above are accepted. This operation never alters interest selections, account eligibility, activation status, or another member's pointer. It is available only during onboarding.

All endpoints are protected by verified Supabase Auth, server-side owner derivation, same-origin PATCH enforcement and default-deny private-table access.

## Existing B2–B3 APIs (Phase A-approved baseline)

`GET /api/account/onboarding` — current user's draft with name, private DOB, selected location ID, interest and topic IDs.

`GET /api/account/catalog` — active interest/topic choices and trusted resolved general location choices in enabled registration countries.

`PATCH /api/account/onboarding` — save any nonempty subset:
```json
{
  "display_name":"A display name",
  "date_of_birth":"2000-01-01",
  "location_id":1,
  "interest_ids":[1,2,3],
  "topic_ids":[1]
}
```
All numeric IDs must come from the catalog. Never use sample IDs above in production. Omitting fields preserves them. Empty interest/topic arrays clear choices before activation.

`POST /api/account/activate` — trusted activation request. Successful activation requires age >=18, a valid name, trusted resolved location, allowed first-registration country, >=3 active interests and >=1 active topic. No optional choice is required.

## Frontend behavior
- Load `/api/account/onboarding`, `/api/account/progress` and `/api/account/catalog` for signed-in onboarding.
- Restore the current step, but do not treat it as eligibility proof.
- Save basics/interests/topics using PATCH onboarding; show field validation errors without revealing raw database messages.
- Navigate between stages with PATCH progress. Skip the optional stages without inventing storage for them.
- Use progress flags for helper messaging; only `POST /api/account/activate` determines actual activation.
- Keep DOB visible only to its owner within the private onboarding/edit context.
- After activation, do not use the onboarding PATCH for profile editing. Phase B5 adds an approved separate edit pathway.
- Do not implement Discover matching/filters/ranking in Phase B. Later B8 adds a gated empty shell.

## B2 catalog provisioning update

The trusted curated general-location import is now committed in
`supabase/migrations/20261203020000_phase_b2_curated_general_locations.sql`.
It includes 2,442 selected Natural Earth localities in 209 country codes, with
coarse published city-center reference coordinates. Coverage is selective,
not exhaustive. Details and source provenance:
`docs/PHASE_B2_LOCATION_CATALOG.md`.

**Country registration remains disabled unless separately enabled by authorized
country-eligibility configuration.** The frontend may see an empty locations
list until that configuration is approved. Do not invent locations, claim
worldwide completeness or silently enable countries.

B2 runtime verification is still pending after this code change.

## Verification
- PostgreSQL tests for stage pointer, invalid step, account locking and activation independence.
- Genuine authenticated session tests for progress reads/writes and invalid/cross-origin attempts.
- Genuine two-user tests for independent progress, restricted/suspended/banned account denial.
- Baseline Phase A migration/RLS/concurrency/auth tests must continue passing.
- A fresh GitHub Actions run is mandatory. Do not claim B1–B3 final acceptance based only on committed code.
