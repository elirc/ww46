# Build Journal

## Stage 1 — Project frame and schema
Built `package.json`, `src/lib/env.ts`, `src/lib/db.ts`, `prisma/schema.prisma`, `prisma/seed.ts`, and `scripts/reset-db.ts`.

Decisions:
- Make tenant boundaries first-class in the schema by putting `organizationId` directly on `Membership`, `Invite`, `Project`, and `AuditLog`.
- Keep the starter self-contained with SQLite, then preserve production-style structure in services and repositories.

Why:
- The architecture should teach the right boundaries even on a zero-infra local setup.

## Stage 2 — Auth and permissions
Built `src/lib/auth/session.ts`, `src/lib/auth/password.ts`, `src/services/auth-service.ts`, `src/lib/authorization/organization-policy.ts`, `src/lib/middleware/require-session.ts`, and `src/lib/middleware/require-organization-access.ts`.

Decisions:
- Use DB-backed opaque sessions instead of a stateless JWT-only flow.
- Separate platform-level privilege from org-level role checks.

Why:
- The session table gives an explicit revocation point, and the separate role systems make tenant auth reviewable.

## Stage 3 — Repository and service layer
Built the repository files under `src/repositories/` and the service files under `src/services/`.

Decisions:
- Keep repositories query-focused and make services own transactions and business rules.
- Add audit logging from write services instead of writing it opportunistically in routes.

Why:
- This makes the request flow predictable and easier to read as the codebase grows.

## Stage 4 — Routes and UI
Built the API routes in `src/app/api/`, the app shell in `src/app/(app)/organizations/[slug]/layout.tsx`, and the client workspaces in `src/components/`.

Decisions:
- Use REST routes plus React Query instead of moving business logic into client components.
- Resolve shell context on the server and keep interactive CRUD in client hooks.

Why:
- The backend patterns stay visible, and client files do not become hidden auth layers.

## Stage 5 — Verification
Built `tests/auth-permission.test.ts`, `tests/validation-boundary.test.ts`, `tests/project-status-transition.test.ts`, and `tests/tenant-isolation.test.ts`.

Decisions:
- Keep the test suite light but target the failure modes that create the most expensive bugs in production.

Why:
- The point of the starter is to teach what must be defended first.

## Decision Log

### Decision 1 — Prisma or Drizzle?
Why it matters: the ORM choice shapes how readable the schema, transactions, and repository layer are for a growing team.

Options:
- Prisma
  Pros: schema-first, easy-to-read models, approachable transaction API, strong fit for teaching service and repository boundaries.
  Cons: less direct SQL expression, less precise control over generated queries.
  Likely future pain: advanced query tuning can require more escape hatches.
- Drizzle
  Pros: very explicit SQL-shaped code, good type fidelity at the query layer.
  Cons: more lower-level setup, less beginner-friendly schema reading, noisier repositories for this sort of starter.
  Likely future pain: junior readers can mistake query construction detail for domain logic.
- Raw SQL helpers
  Pros: maximal control.
  Cons: too much ceremony for a teaching starter.
  Likely future pain: inconsistent query style and harder onboarding.

Chosen: Prisma.

Why this won: `prisma/schema.prisma` plus the repository files under `src/repositories/` make tenant filters and relations easy to audit.

What people notice differently:
- Junior: Prisma models are easier to map to the UI and API.
- Mid-level: transactions in `src/services/project-service.ts` and `src/services/invite-service.ts` stay readable.
- Senior: the repo/service split will hold up longer than a pile of inline SQL builders.

### Decision 2 — Auth.js, Clerk, or custom DB sessions?
Why it matters: auth code is either a visible learning surface or a black box.

Options:
- Custom DB-backed sessions
  Pros: full control, explicit cookie and session table behavior, easy to trace in code.
  Cons: more code to own.
  Likely future pain: more maintenance if social login or SSO is added later.
- Auth.js
  Pros: faster feature breadth, common Next.js fit.
  Cons: more abstraction than this starter needs for teaching backend boundaries.
  Likely future pain: harder for a new engineer to see where session decisions really happen.
- Clerk or another hosted auth product
  Pros: fastest path to polished auth UX.
  Cons: auth becomes mostly vendor configuration instead of code the learner can read.
  Likely future pain: harder to understand how auth interacts with tenant-specific authorization.

Chosen: custom DB-backed sessions in `src/services/auth-service.ts` and `src/lib/auth/session.ts`.

Why this won: the user asked for a production-style learning project grounded in real code paths, and custom sessions keep the flow inspectable.

What people notice differently:
- Junior: the route-to-cookie flow becomes legible.
- Mid-level: revocation through `Session.revokedAt` is a concrete operational feature.
- Senior: the auth core is intentionally small and easy to swap later if external auth is introduced.

### Decision 3 — Where should multi-tenancy live?
Why it matters: tenant isolation can be explicit and reviewable or accidental and brittle.

Options:
- Route guard plus repository-level `organizationId` filters
  Pros: easy to review, easy to test, obvious in code.
  Cons: repetitive discipline is required.
  Likely future pain: reviewers must stay strict about every new repository method.
- Session-only active org context with unscoped repository helpers
  Pros: less parameter passing.
  Cons: easier to forget what tenant a query is really using.
  Likely future pain: hidden cross-tenant mistakes.
- Database row-level security only
  Pros: powerful in production Postgres.
  Cons: too invisible for a teaching starter and not portable to the local SQLite setup.
  Likely future pain: app engineers can stop understanding where access is enforced.

Chosen: explicit `organizationId` in the route path, `requireOrganizationAccess()` in middleware, and scoped repository queries.

Why this won: you can trace the tenant boundary from URL to middleware to service to repository without guessing.

What people notice differently:
- Junior: the route path and repository call line up cleanly.
- Mid-level: the same pattern is reusable across projects, invites, members, and dashboard reads.
- Senior: the inline comments in `src/repositories/*.ts` are a code review aid, not just documentation.

### Decision 4 — PostgreSQL or SQLite?
Why it matters: the default stack prefers PostgreSQL, but the starter also needs to be runnable without extra infrastructure.

Options:
- PostgreSQL with Docker or a hosted service
  Pros: matches production defaults more closely.
  Cons: adds setup friction before the learner even reaches the code.
  Likely future pain: local onboarding becomes an infrastructure exercise.
- SQLite
  Pros: zero extra infra, fast reset loop, easy verification in one workspace.
  Cons: not a perfect stand-in for production operational behavior.
  Likely future pain: some production-only SQL patterns are not exercised.

Chosen: SQLite, with the deviation called out in `README.md` and `docs/architecture/README.md`.

Why this won: the teaching goal is stronger if the user can run the whole app immediately. The multi-tenant architecture is still carried by `src/lib/middleware/require-organization-access.ts` and the repository layer, not by SQLite itself.

What people notice differently:
- Junior: setup stays simple enough to focus on the code.
- Mid-level: the design still stays portable because tenant rules are not DB-vendor magic.
- Senior: the tradeoff is explicit and reversible.

## PR Slices

### Slice 1 — Schema, seed, and local runtime contract
Purpose: establish the runnable data model and environment boundary.

Novel logic files:
- `prisma/schema.prisma`
- `prisma/seed.ts`
- `src/lib/env.ts`
- `src/lib/db.ts`
- `scripts/reset-db.ts`

Reviewer focus:
- `prisma/schema.prisma`, around the tenant-owned models: verify `organizationId` exists anywhere tenant data lives.
- `prisma/seed.ts`, around invite and membership creation: verify seed data exercises multiple orgs and roles.
- `scripts/reset-db.ts`, around SQL generation and execution: verify the project can be bootstrapped repeatedly.

Stronger reviewer catch:
- A junior reviewer might approve a schema where only `Organization` is tenant-owned and child tables rely on implicit joins.

### Slice 2 — Auth, session, and authorization policy
Purpose: make auth and permission checks explicit before CRUD exists.

Novel logic files:
- `src/lib/auth/session.ts`
- `src/lib/auth/password.ts`
- `src/services/auth-service.ts`
- `src/lib/authorization/organization-policy.ts`
- `src/lib/middleware/require-session.ts`
- `src/lib/middleware/require-organization-access.ts`

Reviewer focus:
- `src/services/auth-service.ts`, around `signIn()` and `getCurrentSessionUser()`: verify token hashing and revocation flow.
- `src/lib/middleware/require-organization-access.ts`, around the platform override branch: verify override still keeps a concrete org context.
- `src/lib/authorization/organization-policy.ts`, around `assertValidProjectStatusTransition()`: verify state rules are centralized.

Stronger reviewer catch:
- A junior reviewer might approve storing raw session tokens or letting platform override bypass tenant scoping.

### Slice 3 — Repositories and service layer
Purpose: move business logic and tenant queries out of routes.

Novel logic files:
- `src/repositories/project-repository.ts`
- `src/repositories/invite-repository.ts`
- `src/repositories/membership-repository.ts`
- `src/repositories/audit-log-repository.ts`
- `src/services/project-service.ts`
- `src/services/invite-service.ts`
- `src/services/organization-service.ts`

Reviewer focus:
- `src/repositories/project-repository.ts`, especially `findProjectByIdScoped()` and `updateProjectStatus()`: verify every query touching tenant data includes `organizationId`.
- `src/services/invite-service.ts`, around `acceptOrganizationInvite()`: verify the transaction updates membership and invite state together.
  - **Review note:** it does (`:147-184`). The checks that decide whether acceptance is allowed run before the transaction (`:111-145`), and that is what a reviewer should have flagged. See Finding 2 in `docs/architecture/auth-and-permissions.md` (check C7, run).
- `src/services/organization-service.ts`, around `getOrganizationDashboard()`: verify member dashboards do not fetch admin-only invite data.

Stronger reviewer catch:
- A junior reviewer might approve an `update()` by project ID alone because the route already checked membership.

### Slice 4 — API routes and app shell
Purpose: connect the backend layers to real pages and REST endpoints.

Novel logic files:
- `src/app/api/auth/sign-in/route.ts`
- `src/app/api/organizations/[organizationId]/projects/route.ts`
- `src/app/api/organizations/[organizationId]/projects/[projectId]/route.ts`
- `src/app/api/organizations/[organizationId]/invites/route.ts`
- `src/app/api/organizations/[organizationId]/members/route.ts`
- `src/app/(app)/organizations/[slug]/layout.tsx`
- `src/app/(app)/organizations/[slug]/page.tsx`

Reviewer focus:
- Project route files: verify the order is access guard, parse, validate, service.
- `src/app/(app)/organizations/[slug]/layout.tsx`, around the org lookup: verify not-found and sign-out behavior.
- `src/app/(app)/organizations/[slug]/page.tsx`, around dashboard rendering: verify it consumes a service read model rather than raw repository calls.

Stronger reviewer catch:
- A junior reviewer might approve routes that validate correctly but still contain business writes inline.

### Slice 5 — Client workspaces, tests, and docs
Purpose: make the architecture explorable from the UI and defensible in review.

Novel logic files:
- `src/components/projects/project-workspace.tsx`
- `src/components/organizations/member-access-panel.tsx`
- `src/hooks/use-projects.ts`
- `src/hooks/use-members.ts`
- `tests/*.test.ts`
- `docs/architecture/*.md`
- `docs/learning/*.md`

Reviewer focus:
- `src/hooks/use-projects.ts`, around the query key: verify cache keys include `organizationId`.
- `tests/auth-permission.test.ts` and `tests/tenant-isolation.test.ts`: verify the highest-risk failures are actually covered.
- `docs/learning/flow-traces.md`: verify the docs match real function names and file paths.

Stronger reviewer catch:
- A junior reviewer might approve client components that import Prisma enums directly instead of using browser-safe literal contracts.

## Post-build review

This section was added after reading the finished code against the journal above. It records which decisions held up and what each slice's review missed. Evidence uses `path:line`. "Run" refers to the scratch checks in `docs/learning/testing-rationale.md`.

### Did the decisions hold?

| Decision | Held? | Evidence |
|---|---|---|
| 1. Prisma | yes | repositories are short and readable; the transaction client is passed down cleanly (`db: DatabaseClient = prisma` in every repository function) |
| 2. Custom DB sessions | yes, with one rough edge | revocation works (`session-repository.ts:43-56`); the stale-cookie path calls a cookie write from page renders (`auth-service.ts:73-76`), which Next.js does not allow in Server Components |
| 3. Explicit `organizationId` everywhere | yes | cross-tenant project and invite IDs return 404 (checks C4 and C5, run) |
| 4. SQLite | yes for local use | nothing in the code depends on SQLite. Two later fixes would be easier on Postgres: a partial unique index for one pending invite per email, and row locks for status transitions |

### What each slice's review missed

**Slice 1 (schema).** The reviewer focus asked whether `organizationId` exists on tenant tables. It does. Nobody asked which business rules the schema enforces. Only two are enforced by constraints: one membership per user per organization, and one project code per organization. "One pending invite per email per organization" is enforced only by application code (`invite-service.ts:52-59`), and that check is racy (check C8, run). The `REVOKED` and `EXPIRED` statuses were modeled but never implemented.

**Slice 2 (auth and policy).** The focus on the platform override was right, and the override does keep a concrete organization ID. Missed: the override exists only in the API guard. Pages resolve organizations through `getOrganizationBySlugForUser()` (`organization-service.ts:31-45`), which has no override. A platform admin therefore gets 404 pages. Also missed: `canViewOrganization()` (`organization-policy.ts:40-42`) was written and never used.

**Slice 3 (repositories and services).** Missed: every service validates before it opens its transaction. For creation flows this is harmless. For the two state-changing flows, invite acceptance and project status transitions, it allows races (checks C7 and C10, run). Also missed: `findPendingInviteByEmail()` ignores `expiresAt`, which makes an expired invite block the email forever (check C9, run).

**Slice 4 (routes and shell).** The order "guard, parse, validate, service" is followed in every tenant route. Missed: `parseJsonBody()` does not handle a malformed body, so it returns 500 (check C12, run). The accept route was shipped without any UI that calls it.

**Slice 5 (client, tests, docs).** The cache-key focus was right: every key includes the organization ID (`use-members.ts:39-40`, `use-projects.ts:24`). Missed: the auth-permission test mocks the guard in a way that cannot detect a wrong `minimumRole`, and no test covers invites. The docs described the sign-in step order and the invite acceptance checks inaccurately. Both are corrected in place in `docs/architecture/request-lifecycle.md` and `docs/learning/flow-traces.md`.

### A plausible Slice 6

If this starter were continued, the smallest slice that closes the verified findings would be:

1. `invite-repository.ts`: add `expiresAt: { gt: new Date() }` to `findPendingInviteByEmail()`, and add `status: PENDING` to the `updateInviteStatus()` filter.
2. `invite-service.ts`: catch `P2002` in `acceptOrganizationInvite()` and return 409; require `count === 1` from the invite update; check the email before status and expiry.
3. `project-repository.ts`: include the current status in the update filter. The 409 half is already in place: `project-service.ts:116-118` throws 409 when `count` is not 1, so the filter change alone closes Finding 4.
4. `parse-request.ts`: map `SyntaxError` to `HttpError(400)`.
5. A revoke route for invites (see Rung 5 in `docs/learning/guided-reading-path.md`).
6. Tests 1 to 6 from "Tests worth adding" in `docs/learning/testing-rationale.md`, written first so they fail before the fix.

None of these change the architecture. They tighten checks that are already in the right files.

