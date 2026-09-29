# Testing Rationale

## `tests/auth-permission.test.ts` — `POST /api/organizations/[organizationId]/projects` returns `403`
This test matters because protected write endpoints are where role drift becomes an incident. The route is the place where a forged client request lands, so the test checks the observable contract the API gives back when access is denied.

Production bug this catches:
An org member accidentally gaining admin write power after a route refactor or guard wiring mistake.

What a fuller production suite would add:
An integration test that signs in real seeded users, calls the route with a live session cookie, and verifies both `ORG_MEMBER` rejection and `ORG_ADMIN` success.

## `tests/validation-boundary.test.ts` — `createProjectSchema` rejects malformed `code`
This test matters because validation bugs look harmless during development but create bad rows that haunt every later feature. Project codes are especially important because uniqueness and filtering depend on consistent normalization.

Production bug this catches:
Mixed-case or space-containing project codes slipping into the database and breaking dedupe, search, or reporting logic.

What a fuller production suite would add:
Table-driven tests covering maximum lengths, short descriptions, trimming, and collisions after uppercase normalization.

## `tests/project-status-transition.test.ts` — archived project cannot return to active
This test matters because state transitions are where CRUD apps stop being "simple forms" and start needing domain rules. The test calls the service layer, which is exactly where the real rule should live.

Production bug this catches:
An archived record being silently reactivated and re-entering workflows that assume archive is terminal.

What a fuller production suite would add:
A matrix test of every valid and invalid project transition plus an audit-log assertion after valid transitions.

## `tests/tenant-isolation.test.ts` — `findProjectByIdScoped()` includes `organizationId`
This test matters because one missing tenant filter is enough to leak another customer's data. Repository tests are a good place to pin that query shape down.

Production bug this catches:
A developer refactors the repository to `findUnique({ where: { id } })` and unintentionally turns globally guessable IDs into a cross-tenant read path.

What a fuller production suite would add:
Live database tests that seed multiple organizations and assert an org A request cannot read or mutate org B rows through every repository method.

