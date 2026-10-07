# Load-Bearing Files

## prisma/schema.prisma
- What it does: Defines the relational model, role enums, and tenant-owned tables.
- What calls it: `src/lib/db.ts` through generated Prisma Client, `prisma/seed.ts`, and `scripts/reset-db.ts`.
- What it calls: Nothing directly; Prisma generates code from it.
- What would break or become insecure if this file were wrong: Missing `organizationId` or wrong relations would collapse tenant isolation.
- What a junior engineer would likely miswrite here: Putting role or tenant logic only in app code instead of modeling it in the schema.

## src/services/auth-service.ts
- What it does: Owns sign-in, session lookup, auth guard behavior, and sign-out.
- What calls it: `src/app/api/auth/sign-in/route.ts`, `src/lib/middleware/require-session.ts`, `src/app/sign-in/page.tsx`, and the organization pages.
- What it calls: `src/repositories/user-repository.ts`, `src/repositories/session-repository.ts`, `src/lib/auth/password.ts`, and `src/lib/auth/session.ts`.
- What would break or become insecure if this file were wrong: Users could sign in with bad credentials, stale sessions could survive, or auth could behave differently across routes.
- What a junior engineer would likely miswrite here: Spreading this logic across route files instead of keeping one session source of truth.

## src/lib/middleware/require-organization-access.ts
- What it does: Resolves tenant access context and minimum org role before a request reaches services.
- What calls it: The member, invite, and project API routes.
- What it calls: `src/lib/middleware/require-session.ts`, `src/repositories/membership-repository.ts`, `src/repositories/organization-repository.ts`, and `src/lib/authorization/organization-policy.ts`.
- What would break or become insecure if this file were wrong: A caller could access another organization or platform admin override could accidentally bypass tenant scoping.
- What a junior engineer would likely miswrite here: Returning a boolean instead of a structured access context with `organization`, `effectiveRole`, and `sessionUser`.

## src/lib/authorization/organization-policy.ts
- What it does: Centralizes role ranking and project transition rules.
- What calls it: `src/lib/middleware/require-organization-access.ts`, `src/services/invite-service.ts`, `src/services/project-service.ts`, and `src/services/membership-service.ts`.
- What it calls: `src/lib/http/http-error.ts`.
- What would break or become insecure if this file were wrong: Role checks would drift, archived projects could reactivate, and reviewers would lose a single policy source.
- What a junior engineer would likely miswrite here: Embedding role strings in JSX or route handlers instead of reading them from here.

## src/repositories/project-repository.ts
- What it does: Owns tenant-scoped project reads, counts, and updates.
- What calls it: `src/services/project-service.ts` and `src/services/organization-service.ts`.
- What it calls: Prisma via `src/lib/db.ts`.
- What would break or become insecure if this file were wrong: Project queries could leak across organizations, especially on `findProjectByIdScoped()` or `updateProjectStatus()`.
- What a junior engineer would likely miswrite here: Updating by `id` only because the route already "proved" access.

## src/services/project-service.ts
- What it does: Owns project creation, project list rules, and status transitions.
- What calls it: `src/app/api/organizations/[organizationId]/projects/route.ts` and `src/app/api/organizations/[organizationId]/projects/[projectId]/route.ts`.
- What it calls: `src/lib/authorization/organization-policy.ts`, `src/repositories/project-repository.ts`, `src/repositories/audit-log-repository.ts`, and `src/lib/db.ts`.
- What would break or become insecure if this file were wrong: Duplicate codes could slip in, status transitions could become invalid, and audit logs could miss write events.
- What a junior engineer would likely miswrite here: Treating CRUD like direct repository access with no transaction or domain rule layer.

## src/services/invite-service.ts
- What it does: Owns invite creation, list access, and acceptance.
- What calls it: `src/app/api/organizations/[organizationId]/invites/route.ts` and `src/app/api/organizations/[organizationId]/invites/[inviteId]/accept/route.ts`.
- What it calls: `src/repositories/invite-repository.ts`, `src/repositories/membership-repository.ts`, `src/repositories/user-repository.ts`, `src/repositories/audit-log-repository.ts`, and `src/lib/authorization/organization-policy.ts`.
- What would break or become insecure if this file were wrong: A user could accept the wrong invite, duplicate memberships could be created, or admins could spam duplicate pending invites.
- **Correction (what the file guards today):** duplicate memberships are prevented by the database (`@@unique([organizationId, userId])`, `prisma/schema.prisma:88`), not by this file. The file's own "already a member" check (`:138-145`) runs before the transaction and does not stop two concurrent acceptances (check C7, run). Likewise, the duplicate-pending-invite check (`:52-59`) is a read followed by a write and does not stop two concurrent creates (check C8, run). Both checks work for requests that arrive one at a time.
- What a junior engineer would likely miswrite here: Forgetting the transaction around membership creation plus invite-state update.

## src/app/api/organizations/[organizationId]/projects/route.ts
- What it does: Demonstrates the intended HTTP boundary shape for tenant CRUD.
- What calls it: `src/components/projects/project-workspace.tsx` through `src/hooks/use-projects.ts`.
- What it calls: `src/lib/middleware/require-organization-access.ts`, `src/lib/http/parse-request.ts`, `src/lib/validation/project-schemas.ts`, and `src/services/project-service.ts`.
- What would break or become insecure if this file were wrong: Validation could run too late, auth could be skipped, or route behavior could diverge from the rest of the API.
- What a junior engineer would likely miswrite here: Building the project object inline and writing it directly with Prisma.

## src/services/organization-service.ts
- What it does: Builds the app shell org list and dashboard read model.
- What calls it: `src/app/page.tsx`, `src/app/sign-in/page.tsx`, `src/app/(app)/organizations/[slug]/layout.tsx`, and `src/app/(app)/organizations/[slug]/page.tsx`.
- What it calls: `src/repositories/organization-repository.ts`, `src/repositories/membership-repository.ts`, `src/repositories/project-repository.ts`, `src/repositories/invite-repository.ts`, and `src/repositories/audit-log-repository.ts`.
- What would break or become insecure if this file were wrong: The server-rendered shell could show the wrong orgs, or member dashboards could pull admin-only data.
- What a junior engineer would likely miswrite here: Building the dashboard directly in the page and losing a reusable read-model boundary.

## src/repositories/invite-repository.ts
- What it does: Owns every invite query: list, pending count, pending-by-email, scoped lookup, create, and scoped status update.
- What calls it: `src/services/invite-service.ts` and `src/services/organization-service.ts` (the pending count).
- What it calls: Prisma via `src/lib/db.ts`.
- What would break or become insecure if this file were wrong: Dropping `organizationId` from `findInviteByIdScoped()` (`:66-87`) or `updateInviteStatus()` (`:105-128`) would let an invite ID from one organization be accepted through another organization's URL, creating a membership in the wrong tenant.
- What a junior engineer would likely miswrite here: Forgetting the time dimension. `findPendingInviteByEmail()` (`:53-64`) treats "pending" as a status only, so an expired row still counts as pending (Finding 1, check C9, run).

## src/lib/http/api-response.ts and src/lib/http/parse-request.ts
- What they do: Turn thrown errors into JSON responses, and turn request bodies into validated input.
- What calls them: Every route handler under `src/app/api/`.
- What they call: `src/lib/http/http-error.ts`, `zod`, `next/server`.
- What would break if these files were wrong: Every API status code. A wrong branch order in `handleRouteError()` could turn a 403 into a 500.
- What a junior engineer would likely miswrite here: Assuming every bad body is a `ZodError`. `request.json()` throws `SyntaxError` first (`parse-request.ts:13`), which becomes 500 (Finding 7, check C12, run).

## src/repositories/session-repository.ts and src/lib/auth/session.ts
- What they do: Create, find and revoke sessions; build tokens; read and write the cookie.
- What calls them: `src/services/auth-service.ts` only.
- What they call: Prisma, `node:crypto`, `next/headers`, `date-fns`.
- What would break or become insecure if these files were wrong: Dropping `revokedAt: null` or the `expiresAt` filter from `findValidSessionByTokenHash()` (`session-repository.ts:22-29`) would make signed-out and expired sessions valid again. Storing `rawToken` instead of `tokenHash` (`session.ts:24-32`) would turn a read-only database leak into account takeover.
- What a junior engineer would likely miswrite here: Clearing a cookie from code that may run during a Server Component render. `getCurrentSessionUser()` does exactly this when the cookie is stale (`auth-service.ts:73-76`). See the debugging scenarios in `docs/architecture/auth-and-permissions.md`.

## src/repositories/membership-repository.ts
- What it does: Finds one membership by the compound key, lists members, creates memberships.
- What calls it: the organization guard, `invite-service.ts`, `membership-service.ts`, `organization-service.ts`.
- What it calls: Prisma.
- What would break or become insecure if this file were wrong: `findMembership()` is the single lookup that decides tenant access for every tenant API route (`require-organization-access.ts:22-25`). If it searched by `userId` only, any member of any organization would pass the guard for every organization.
- What a junior engineer would likely miswrite here: Using `findFirst({ where: { userId } })` "because the organization is checked later". It is not checked later.

## src/lib/env.ts and src/lib/db.ts
- What they do: `env.ts` parses three environment variables with defaults (`:9-13`). `db.ts` builds one `PrismaClient` with that URL and reuses it across hot reloads outside production (`:24-28`).
- What calls them: `db.ts` is imported by every repository. `env.ts` is imported by `db.ts` and `src/lib/auth/session.ts`.
- What would break if these files were wrong: Everything that touches the database or the session lifetime. Because `env` is parsed at import time (`env.ts:15-19`), a bad `SESSION_TTL_HOURS` (for example `0` or `abc`) makes the first import throw, and every route fails.
- What a junior engineer would likely miswrite here: Creating a new `PrismaClient` per request. The `globalForPrisma` cache exists to prevent that in development.
- Also note: `DatabaseClient` (`db.ts:30`) is the union type that lets repository functions accept either the root client or a transaction client. That one type is what makes the "pass `tx` down" pattern in the services work.

## Change impact table

| If you change... | Re-check... |
|---|---|
| `membershipRank` or any `can*` helper in `organization-policy.ts` | the route gate table in `auth-and-permissions.md`, and the client copies in `member-access-panel.tsx:13-15` and `project-workspace.tsx:20-22` |
| `assertValidProjectStatusTransition()` | the UI's `nextSteps` (`project-workspace.tsx:36-41`) and `tests/project-status-transition.test.ts` |
| any `MembershipRole` or `ProjectStatus` value in `schema.prisma` | `src/lib/contracts/frontend-types.ts`, which duplicates them as string literals for the browser |
| `createInviteSchema` email transform | the `!==` comparison at `invite-service.ts:134` and `signInSchema` at `auth-schemas.ts:10` |
| the shape returned by `requireOrganizationAccess()` | every tenant route reads `access.sessionUser.id` and `access.effectiveRole` |
| `prisma/schema.prisma` | run `pnpm db:reset`, then commit the regenerated `prisma/init.sql` |

