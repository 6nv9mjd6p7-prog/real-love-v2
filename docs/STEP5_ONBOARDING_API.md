# Real Love V2 — Step 5 onboarding backend contract (provisional)

Owner: Chat 03 (Core Build). Consumers: Chat 05 (Frontend Build).
Status: IMPLEMENTED IN SOURCE, RUNTIME VERIFICATION PENDING.
No production deployment or paid services.

## Authentication
All routes require a genuine, email-verified Supabase Auth session held in
HTTP-only cookies. No client-supplied user ID is accepted. A 401 response
means the session is missing/expired; the frontend can call GET
`/api/auth/session` to refresh the server-managed cookie before retrying.
The application must never infer active eligibility from Auth alone.

## Read my onboarding
`GET /api/account/onboarding`

Returns only the authenticated member's draft:
`{status, onboarding_step, display_name, bio, location_id, date_of_birth, interest_ids, topic_ids}`
with absent fields null and unselected IDs as empty arrays. Status is `onboarding` or `active`.
Restricted, suspended, banned and deleting accounts receive 403.

## Fetch selection catalogs
`GET /api/account/catalog`

Returns `{interests:[{id,slug,label}],topics:[{id,slug,label}],
locations:[{id,country_code,region,locality}]}`.
Only active interests/topics and resolved registration-enabled locations are returned.
No precise/reference coordinates are exposed.
The catalogs require real reference data to be provisioned by trusted backend
operations; the migration intentionally adds no invented cities or interests.

## Save onboarding draft
`PATCH /api/account/onboarding`
`Content-Type: application/json`

Any nonempty subset of:
```json
{"display_name":"A name","date_of_birth":"2000-01-01",
 "location_id":1,"interest_ids":[1,2,3],"topic_ids":[1]}
```
Omitted fields are unchanged. Empty interest/topic arrays clear those selections
during onboarding. ID sets must use IDs from the approved catalog.
Location selection requires an already resolved location.
The backend disallows non-onboarding status, other-user identifiers, underage DOBs,
cross-origin writes, and unauthorized access. It returns the updated own draft.

## Complete onboarding
`POST /api/account/activate` — no body.

Returns `{"status":"active"}` only if the trusted database enforces:
age >=18, display name/profile, resolved location, 3 active interests,
1 active topic, and initial registration-country eligibility.
The browser cannot write status or onboarded_at directly.
An incomplete account receives HTTP 400; restricted accounts receive 403.

## Frontend guidance
Use clear no-data and error states, real catalog IDs, accessible validation,
and the four approved onboarding stages (Basics, Interests & Topics,
optional Perspective, optional Communication Style).
This contract is a minimal Step 5 backend slice, not a newly approved
product scope. Perspective and communication-specific storage is not implemented
in this slice. Do not hardcode production sample IDs or use an admin key.

## Pending acceptance
A fresh GitHub Actions run must execute the Step 5 SQL role tests,
genuine-session API smoke tests, existing Step 4 regressions, lint,
TypeScript check, and production build. Independent genuine User A/User B
API isolation and all account statuses remain final Step 5 acceptance items.
