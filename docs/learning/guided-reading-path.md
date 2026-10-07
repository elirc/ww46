# Guided Reading Path

## Step 1 — prisma/schema.prisma
**Why read this:** This is the real system boundary. Every tenant-owned table and role enum starts here.
**What to look for:** `organizationId` on `Membership`, `Invite`, `Project`, and `AuditLog`, plus the `MembershipRole` and `ProjectStatus` enums.
**What to trace:** `src/lib/db.ts` uses the generated client, and repository files such as `src/repositories/project-repository.ts` assume these model names and relations.
**What a junior would likely miss:** Putting tenant scoping only on parent records instead of directly on tenant-owned child tables.

## Step 2 — src/lib/env.ts
**Why read this:** This file makes runtime config explicit instead of letting env reads leak everywhere.
**What to look for:** `envSchema.parse()` as the single place config is validated.
**What to trace:** `src/lib/db.ts` and `src/lib/auth/session.ts` both depend on this contract.
**What a junior would likely miss:** Using `process.env` inline in services and middleware, then discovering config drift only at runtime.

## Step 3 — src/lib/auth/session.ts
**Why read this:** This file shows how the app handles opaque DB-backed sessions without an auth framework hiding the mechanics.
**What to look for:** `buildSessionPayload()`, `hashSessionToken()`, `setSessionCookie()`, and the comment about not storing raw tokens.
**What to trace:** `src/services/auth-service.ts` calls this file, and route/page auth flows depend on it indirectly.
**What a junior would likely miss:** Persisting the raw token instead of the hash.

## Step 4 — src/services/auth-service.ts
**Why read this:** This is the full auth orchestration layer.
**What to look for:** `signIn()`, `getCurrentSessionUser()`, and `requireCurrentSessionUser()`.
**What to trace:** Called by `src/app/api/auth/sign-in/route.ts`, `src/lib/middleware/require-session.ts`, and the organization pages under `src/app/(app)/organizations/`.
**What a junior would likely miss:** Letting each route decide its own session semantics instead of centralizing them here.

## Step 5 — src/lib/authorization/organization-policy.ts
**Why read this:** This is the role ladder and transition policy in one place.
**What to look for:** `membershipRank`, `assertMinimumMembershipRole()`, `canManageInvites()`, and `assertValidProjectStatusTransition()`.
**What to trace:** `src/lib/middleware/require-organization-access.ts`, `src/services/invite-service.ts`, and `src/services/project-service.ts` all lean on this file.
**What a junior would likely miss:** Scattering role strings across route handlers instead of reading them from a policy file.

## Step 6 — src/lib/middleware/require-organization-access.ts
**Why read this:** This is the load-bearing tenant access guard.
**What to look for:** The membership lookup, the platform admin override, and the senior note about keeping downstream queries scoped even during override.
**What to trace:** Called by `src/app/api/organizations/[organizationId]/projects/route.ts`, `src/app/api/organizations/[organizationId]/invites/route.ts`, and `src/app/api/organizations/[organizationId]/members/route.ts`. (Also by `src/app/api/organizations/[organizationId]/projects/[projectId]/route.ts:20-23`. It is not called by the accept route, and not by any page.)
**What a junior would likely miss:** Thinking the guard alone solves tenant isolation and then forgetting to scope the repository query too.

## Step 7 — src/repositories/project-repository.ts
**Why read this:** This is the clearest example of the repository pattern in the codebase.
**What to look for:** `listProjectsByOrganization()`, `findProjectByIdScoped()`, and `updateProjectStatus()` all carry `organizationId`.
**What to trace:** Called by `src/services/project-service.ts`.
**What a junior would likely miss:** Updating a project by `id` only because the route already checked membership.

## Step 8 — src/services/project-service.ts
**Why read this:** This is where CRUD stops being "just database writes" and becomes product logic.
**What to look for:** `createOrganizationProject()` for transaction + audit behavior, and `transitionOrganizationProjectStatus()` for status-guard logic.
**What to trace:** Called by the project routes in `src/app/api/organizations/[organizationId]/projects/`.
**What a junior would likely miss:** Treating the service as a thin pass-through and pushing transition rules into routes or UI code.

## Step 9 — src/repositories/invite-repository.ts
**Why read this:** This file shows the same tenant-scoping discipline on a more security-sensitive workflow.
**What to look for:** `findInviteByIdScoped()` and `updateInviteStatus()` both use the org filter, not just the invite ID.
**What to trace:** Called by `src/services/invite-service.ts`.
**What a junior would likely miss:** Assuming invite IDs are enough to safely mutate invite state.

## Step 10 — src/services/invite-service.ts
**Why read this:** This is the most stateful workflow in the starter.
**What to look for:** `createOrganizationInvite()` checking for duplicate pending invites and existing membership, plus `acceptOrganizationInvite()` using a transaction.
**What to trace:** Called by `src/app/api/organizations/[organizationId]/invites/route.ts` and `src/app/api/organizations/[organizationId]/invites/[inviteId]/accept/route.ts`.
**What a junior would likely miss:** Accepting an invite without re-checking that the signed-in email matches the invite email.

## Step 11 — src/app/api/organizations/[organizationId]/projects/route.ts
**Why read this:** This is the cleanest route boundary example.
**What to look for:** The order: tenant access first, then Zod parse, then service call.
**What to trace:** Calls `requireOrganizationAccess()`, `createProjectSchema`, and `createOrganizationProject()`.
**What a junior would likely miss:** Mixing validation, auth, and business writes together inside the route body.

## Step 12 — src/app/(app)/organizations/[slug]/layout.tsx
**Why read this:** This shows how server-rendered shell data is kept out of client hooks.
**What to look for:** The redirect, the `listOrganizationsForAppShell()` call, and the selected-org lookup.
**What to trace:** Calls `src/services/auth-service.ts#getCurrentSessionUser()` and `src/services/organization-service.ts#getOrganizationBySlugForUser()`, then renders `src/components/organizations/organization-switcher.tsx`.
**What a junior would likely miss:** Re-fetching org shell data in every client component instead of resolving it once on the server.

## Step 13 — src/components/projects/project-workspace.tsx
**Why read this:** This shows the frontend boundary staying thin even with interactive CRUD.
**What to look for:** It uses hooks and local form state, but no Prisma, no service imports, and no hidden permission enforcement.
**What to trace:** Calls `src/hooks/use-projects.ts`, which calls `/api/organizations/[organizationId]/projects`.
**What a junior would likely miss:** Thinking the disabled buttons are the real auth layer instead of just a UX hint.
**Correction:** the controls are not disabled, they are not rendered. The create form is wrapped in `{canManage ? (...) : null}` (`:89-139`), and `ProjectStatusControls` returns `null` for non-admins (`:43-45`). The point stands: the server re-checks everything.

## Step 14 — scripts/reset-db.ts
**Why read this:** This is a practical "make the starter reproducible" file.
**What to look for:** Regenerating SQL from `prisma/schema.prisma`, executing it into SQLite, and reseeding with `prisma/seed.ts`.
**What to trace:** Called by `package.json#db:push` and `package.json#db:reset`.
**What a junior would likely miss:** Leaving setup as a private notebook of shell commands instead of a repeatable project script.
**Also notice:** the script overwrites the committed `prisma/init.sql` on every run (`:43-47`). That keeps the SQL in step with the schema, but it means a reset can leave a modified tracked file behind.

## Step 15 — src/lib/http/api-response.ts and src/lib/http/parse-request.ts
**Why read this:** These two short files decide every error status the API can return.
**What to look for:** The three branches of `handleRouteError()` (`api-response.ts:19-54`) and the bare `request.json()` in `parseJsonBody()` (`parse-request.ts:13`).
**What to trace:** Every route's `catch` block calls `handleRouteError()`.
**What a junior would likely miss:** A malformed body is not a `ZodError`. It is a `SyntaxError`, which falls into the 500 branch.

## Step 16 — src/services/organization-service.ts
**Why read this:** It is the read side of the app, and it is where pages get their tenant context.
**What to look for:** `getOrganizationBySlugForUser()` (`:31-45`) resolves through the user's own membership. `getOrganizationDashboard()` (`:47-81`) re-checks membership and hides the invite count from members.
**What to trace:** The layout and all three organization pages.
**What a junior would likely miss:** This path has no platform-admin override, unlike the API guard. Pages and API routes therefore disagree about what a platform admin can see.

## Step 17 — src/hooks/use-members.ts and src/hooks/use-projects.ts
**Why read this:** They show how the client keeps tenant data apart in its cache.
**What to look for:** Query keys that start with `["organizations", organizationId, ...]` (`use-members.ts:39-40`, `use-projects.ts:24`), and targeted invalidation after mutations.
**What to trace:** `src/lib/fetcher.ts`, which unwraps `{ data }` and throws on `{ error }`.
**What a junior would likely miss:** The cache key is a correctness boundary here, not only a performance detail. Without the organization ID, switching organizations could briefly show the previous tenant's list from cache (`staleTime` is 15 seconds, `src/components/providers/app-providers.tsx:19`).

## Reading rungs with exercises

Work these after the steps above. Each has an expected answer drawn from the code. Check yourself before reading the answer.

### Rung 1 — Status codes from memory

For each request, predict the status code.

1. `member@acme.test` sends `POST /api/organizations/<acmeId>/projects` with a valid body.
2. `member@acme.test` sends the same request with the body `not json`.
3. `admin@acme.test` sends it with the body `not json`.
4. `owner@globex.test` sends `GET /api/organizations/<acmeId>/members`.
5. Signed out, anyone sends `GET /api/me`.
6. `admin@acme.test` sends `PATCH` on an `ARCHIVED` Acme project with `{ "status": "DRAFT" }`.

Answers:
1. 403. The guard rejects before parsing (`projects/route.ts:43-46`).
2. 403. Same reason. The body is never read.
3. 500. The guard passes, then `request.json()` throws `SyntaxError` (Finding 7).
4. 404. Not a member, not a platform admin (`require-organization-access.ts:55`).
5. 200 with `{ "data": null }`. `/api/me` uses `getCurrentSessionUser()`, not the guard (`src/app/api/me/route.ts:12-13`).
6. 409. `ARCHIVED -> DRAFT` is refused just like `ARCHIVED -> ACTIVE` (check C2, run).

### Rung 2 — Find the tenant filter

For each repository function, say which argument carries the tenant boundary, or why none is needed.

1. `findMembership()`
2. `listOrganizationsForUser()`
3. `updateInviteStatus()`
4. `findUserByEmail()`

Answers:
1. The compound unique key `organizationId_userId` (`src/repositories/membership-repository.ts:13-16`).
2. None by organization. It is scoped by `userId` and returns only the caller's own memberships (`src/repositories/organization-repository.ts:13-14`).
3. `organizationId` in the `updateMany()` filter (`src/repositories/invite-repository.ts:116-120`).
4. None. `User` is not tenant-owned. A user can belong to many organizations.

### Rung 3 — Spot the race

Read `acceptOrganizationInvite()` (`src/services/invite-service.ts:106-185`) and answer:
1. Which checks run before the transaction?
2. Which database constraint saves the day if two acceptances race, and what does the client see?
3. Which single change to `updateInviteStatus()` would make the invite update itself refuse a second acceptance?

Answers:
1. All six: actor, scoped invite, `PENDING`, expiry, email, existing membership (`:111-145`).
2. `@@unique([organizationId, userId])` on `Membership` (`prisma/schema.prisma:88`). The loser gets 500, because `P2002` is not mapped (check C7, run).
3. Add `status: InviteStatus.PENDING` to the `where` clause (`invite-repository.ts:116-120`) and have the service throw 409 when `count` is 0.

### Rung 4 — Follow the email

An admin types `  Pat@Example.COM ` into the invite form. Trace the value.

Answer: `createInviteSchema` trims and lowercases it to `pat@example.com` (`src/lib/validation/invite-schemas.ts:11`). That is what `findPendingInviteByEmail()`, `findUserByEmail()` and `createInvite()` see. At acceptance, the stored `pat@example.com` is compared with `!==` against the signed-in user's stored email (`invite-service.ts:134`). The user's email is stored exactly as the seed wrote it, and sign-in also lowercases input (`src/lib/validation/auth-schemas.ts:10`). So the match works as long as `User.email` is stored lowercase. A mixed-case `User.email` would fail with 403 (check C6, run). No other normalization happens (no Unicode folding, no plus-address handling).

### Rung 5 — Make a change safely

Task: add `DELETE /api/organizations/[organizationId]/invites/[inviteId]` that sets the invite to `REVOKED`.

Expected shape, based on the existing patterns:
- Route: `requireOrganizationAccess({ organizationId, minimumRole: ORG_ADMIN })` first, like `invites/route.ts:43-46`.
- Service: a `revokeOrganizationInvite()` in `invite-service.ts` that re-checks `canManageInvites()`, loads the invite with `findInviteByIdScoped()`, refuses anything not `PENDING` with 409, then in one transaction calls `updateInviteStatus({ status: REVOKED, ... })` and `createAuditLog({ action: "invite.revoked", ... })`.
- Repository: no change needed. `updateInviteStatus()` already scopes by `organizationId`.
- Test: copy `tests/tenant-isolation.test.ts`'s style to pin the scoped `where`, and copy `tests/project-status-transition.test.ts`'s style for the 409 on a non-pending invite.

This would also give admins a way out of Finding 1.

