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
**What to trace:** Called by `src/app/api/organizations/[organizationId]/projects/route.ts`, `src/app/api/organizations/[organizationId]/invites/route.ts`, and `src/app/api/organizations/[organizationId]/members/route.ts`.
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

## Step 14 — scripts/reset-db.ts
**Why read this:** This is a practical "make the starter reproducible" file.
**What to look for:** Regenerating SQL from `prisma/schema.prisma`, executing it into SQLite, and reseeding with `prisma/seed.ts`.
**What to trace:** Called by `package.json#db:push` and `package.json#db:reset`.
**What a junior would likely miss:** Leaving setup as a private notebook of shell commands instead of a repeatable project script.

