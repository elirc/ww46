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

