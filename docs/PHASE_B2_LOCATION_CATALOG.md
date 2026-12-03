# Phase B2 — Trusted General-Location Catalog

**Status:** Committed, not runtime-accepted until the next GitHub Actions verification.
**Owner:** Chat 03; UI consumer: Chat 05.

## Dataset and coverage

The existing `public.general_locations` table is populated with **2,442** distinct locality choices in **209** ISO-style country codes (from Natural Earth 10m simple populated places). The import uses all populated places with `scalerank <= 6`, valid two-letter `iso_a2`, a nonempty locality name, and finite reference latitude/longitude. Duplicate country/region/locality triples are deduplicated.

Source: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_populated_places_simple.geojson

Pinned source Git blob SHA: `4da9c6b27b5cd41d7c930ea9cd0c1f84548b65fb`

License: Natural Earth public domain; https://www.naturalearthdata.com/about/terms-of-use/

The region field uses the source `adm1name`, not a government-verified postal region. The catalog is a **selective set of mapped cities**, not an exhaustive city/town list and not a detailed address database. Members in rural or smaller localities may need to choose a nearby general area until coverage improves. Names, disputed regions and administrative codes require periodic curation.

## Privacy and permissions

- Coordinates are published **city-center reference points**, rounded to 0.001 degrees. They must never be accepted from browser submissions as member coordinates.
- Browser only submits `location_id` from the trusted list.
- Profile coordinates never represent a user's precise home, GPS, street or live location.
- The existing verified owner-only onboarding RPC validates the selected location ID and membership status. Private DOB remains separate.
- **No new table grants or RLS policies**. FORCE RLS, restricted schema and owner isolation stay unchanged.
- **No changes to country eligibility**. The import does not silently enable signup or discovery in any country.

## Important launch configuration

The existing `/api/account/catalog` endpoint only returns locations where the corresponding `public.country_eligibility` row has `registration_enabled=true` and `effective_at <= now()`.

Therefore, installing the location dataset does **not** make every imported location selectable immediately. With no countries explicitly enabled, location choices will be empty. Chat 01 must authorize the country-eligibility configuration for the next test/pilot; preserve global product intent without silently changing enrollment policy.

No service-role keys or direct table access should be exposed to the frontend. Never hardcode IDs.

## Frontend use

- Call `GET /api/account/catalog` after authenticated signup.
- Display searchable country → region → general locality choices derived from the result.
- Display limited coverage and an appropriate no-results state rather than suggesting comprehensive worldwide service.
- Store selected `location_id` by `PATCH /api/account/onboarding`.
- Do not ask for GPS permission, street address, precise coordinates or device location.

## Acceptance evidence

- New source migration: `supabase/migrations/20261203020000_phase_b2_curated_general_locations.sql`.
- PostgreSQL runtime checks: `review/TEST_PHASE_B2_CATALOG.sql`.
- Existing authenticated two-user API test checks allowed catalog response, avoids coordinate disclosure and verifies owner isolation.
- A fresh GitHub Actions run must pass migration/reset, PostgreSQL catalog assertions, Phase A security regressions, 37+ application tests, lint, typecheck, build and real Auth API integration.

## Deferred

A provenance-backed expansion of smaller places, approved country activation and optional perspective/communication storage are **not** part of this seed migration.
