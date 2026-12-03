# Real Love V2 — F2 Basics preview

This implements the **first approved onboarding stage** with reusable F1 components. The other three stages (Interests & Topics, optional Perspectives, optional Communication Style) are not yet implemented.

## Run locally

With Node.js 22, clone the repository, select the frontend/f2-onboarding-basics branch, run npm ci and npm run dev, then open:

- /ui-kit — F1 shared components and link to Basics
- /onboarding/basics — interactive stage-1 preview

Both routes intentionally return **404 in production**. They cannot be used as an account-creation shortcut.

## UX contract

Required fields: display name (1–80 characters), date of birth (private; must be at least 18), city or general area, country. State/region is optional. General location is manual, without GPS or address capture.

- Back navigates to the local preview index.
- Continue validates client inputs, focuses the first invalid field and explains errors.
- The success state explicitly says this is local validation, not saved account data.
- No input is persisted in storage, sent to an API, or logged.
- Validation lives in validation.ts and is unit-tested with exact age/date boundaries.
- The browser smoke test exercises keyboard focus, age errors, responsive widths and production 404 guards.

This shape is a **frontend draft**, not a server contract. Chat 03 must own authentication/account authorization, location resolution and country eligibility, private DOB storage, and all server-side validation before this stage is connected to a real account.

## Acceptance and remaining review

- Automated tests, TypeScript, lint, production build and Chrome browser smoke must pass.
- Screenshots at 320px, 375px, 768px, 1280px are CI artifacts for visual review.
- Full screen-reader manual testing and Chat 02's complete approved typography/color/token comparison are still outstanding; the current base palette is provisional.
- No backend migrations, RLS rules, account APIs, or auth pages should change in F2.
- Keep the stacked PR draft, do not deploy publicly, and do not merge into main until these gates are satisfied.

Next dependency: **F2 Interests & Topics stage**, requiring at least three interests and one topic, with catalog/service contracts to be supplied by Chat 03. No invented backend or catalog entries.
