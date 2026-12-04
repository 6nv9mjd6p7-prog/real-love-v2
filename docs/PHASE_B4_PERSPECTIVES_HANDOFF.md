# Phase B4 — Perspectives backend contract (approved limits)

**Status:** Implemented in source; fresh GitHub Actions runtime verification is required.
**Authoritative decision:** Chat 01 conditional approval of GitHub Issue #4: maximum **3 perspectives**, maximum **300 characters each**, individual visibility, optional and private by default.
**Scope:** Perspectives only. The communication-style format has NOT been confirmed from the authoritative Chat 02 contract, so no communication storage or API was implemented.

## Data model

New versioned migration: `supabase/migrations/20261204000000_phase_b4_perspectives.sql`.

Private table `app_private.user_perspectives`:
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references app_private.accounts(id) on delete cascade`
- `position smallint not null check(position between 1 and 3)`
- `body text not null check(length(btrim(body)) between 1 and 300)`
- `visibility text not null default 'private' check(visibility in ('discover','connections_only','private'))`
- `created_at`, `updated_at` timestamptz
- `unique(user_id, position)`

Owner identity is immutable; account row is locked on writes. FORCE RLS and default-deny table access remain intact. No direct table access to clients, and no nonowner viewer projection is available.

## HTTP API for Chat 05

All calls require a valid email-verified member session. Owner's account status must be `onboarding` or `active`. Restricted, suspended, banned, and deleting accounts are denied. All private responses are noncacheable.

`GET /api/account/perspectives`

Returns an ordered array of only the authenticated owner's entries:
```json
[
  {"id":"<generated-uuid>","body":"A perspective","visibility":"private","position":1}
]
```
Returns `[]` if skipped/empty.

`PUT /api/account/perspectives`

Atomically replaces all perspective entries for the authenticated owner:
```json
{
  "items":[
    {"body":"Curiosity helps me connect with people."},
    {"body":"We can disagree respectfully.","visibility":"discover"}
  ]
}
```

- `items` must be an array with 0–3 entries.
- Each `body` is trimmed, 1–300 characters.
- `visibility` may be omitted (defaults to `private`) or one of `discover`, `connections_only`, `private`.
- Unknown keys and user-supplied IDs/owner IDs are rejected.
- `{"items":[]}` explicitly removes all entries: optional participation/skipping is permitted.
- IDs and positions are created by the database; replacements are atomic and serialized through a locked account row.
- Browser must send a same-origin JSON request; do not treat appearance of a visibility value as permission to expose that entry to another person.

**Important privacy rule:** B4 never returns another user's perspectives, even with visibility `discover`. Nonowner projections will be reviewed and implemented only in B6 with authoritative status, connection and block checks. No Discover matching is implemented.

## Verified by suite when run

- 3 accepted, 4 rejected; 300 accepted, 301 rejected.
- Private default; enum validation and unknown values denied.
- A/B owner isolation and direct private-table denial.
- Restricted account read and write denied.
- Failed replacements preserve prior entries; empty replacement clears.
- Two independent PostgreSQL sessions exercise concurrent writes with account locking.
- Existing Phase A / Phase B1–B3 regression workflow must continue passing.

## Pending decision

Chat 02 communication-style UX contract remains unverified from accessible authoritative files. The proposed 500-character communication free text in Issue #4 is NOT approved as an implementation. Obtain exact structured choices or approved free-text format from Chat 02 before implementing the second optional-data table.

## Exclusions

No communications storage, B6 nonowner projection, Discovery matching, Connections/Circles/Messaging, V1 backend reuse, production deployment or paid services.
