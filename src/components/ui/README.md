# Real Love V2 — F1 reusable UI

Status: isolated frontend branch, awaiting Chat 02 visual-token reconciliation and Chat 03 compatibility review. This work does NOT activate onboarding, discovery, invitations, chat, or any data authorization.

## Components

- Button: primary, secondary, ghost, destructive; loading, disabled, full width. Defaults to type="button"; use type="submit" in forms.
- TextField, TextAreaField: native input constraints; visible labels; linked help/errors; aria-invalid; forwardRef.
- Card, CardTitle: composable surfaces.
- Avatar: decorative photo or initials. Callers must pass ONLY backend-authorized photos; this component does not determine image visibility.
- Chip: readable, noninteractive interests/topics.
- Notice, LoadingState, EmptyState: consistent feedback; errors use alert semantics.
- PrimaryNavigation: Discover, Chats, Profile; not mounted until destination pages exist.
- AppShell: responsive main region with optional navigation. Do not nest inside another main element.

All exports: src/components/ui/index.ts. Tokens/styles: src/components/ui/tokens.css, imported once by src/app/globals.css.

The token values are derived from the currently checked-in baseline stylesheet (#292e72 brand, #20232a text, light background) and are **provisional**, not a claim of exact Chat 02 approval. When the signed-off Chat 02 values are accessible, reconcile ONLY the central tokens and any explicitly required component specs before merge. Avoid making an independent product/design decision here.

## Local inspection

Run npm ci, npm run dev, and open /ui-kit. This nonfunctional component preview displays only illustrative sample content. In production the route calls notFound() and should return 404.

## Validation

Run npm run check. Frontend CI is separate from the backend's manually dispatched database verification workflow. CI validates source tests, lint, TypeScript and Next.js build. Browser, mobile-viewport and assistive-technology manual QA remains necessary before approval; code and static checks alone are not a substitute.

## Integration rules

Do not import backend authorization or service keys into this package. Never bypass server-side privacy filtering. No mocked members are used in production screens, and no routes for onboarding or discovery have been enabled. Chat 03 owns authentication and backend integration.
