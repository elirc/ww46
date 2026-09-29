# Concepts Demonstrated

## Service layer
Where to look: `src/services/project-service.ts` — `createOrganizationProject()` and `transitionOrganizationProjectStatus()` own rules that are bigger than a single query.
Also see: `src/app/api/organizations/[organizationId]/projects/route.ts` for the thin route that calls the service.
Risk if wrong: Business rules drift into routes and UI components, making behavior inconsistent.

## Repository pattern
Where to look: `src/repositories/project-repository.ts` — `findProjectByIdScoped()` and `updateProjectStatus()` are the database boundary.
Also see: `src/repositories/invite-repository.ts` for the same pattern on a stateful workflow.
Risk if wrong: Prisma queries get duplicated across services and tenant filters start to disappear.

## Zod validation boundary
Where to look: `src/lib/validation/project-schemas.ts` — `createProjectSchema` normalizes `code` and rejects malformed input before service code runs.
Also see: `src/lib/http/parse-request.ts` for the shared request parser.
Risk if wrong: Invalid input reaches transactions and produces partial or inconsistent writes.

## Auth/session flow
Where to look: `src/services/auth-service.ts` — `signIn()` and `getCurrentSessionUser()` coordinate the full auth path.
Also see: `src/lib/auth/session.ts` for token hashing and cookie writes.
Risk if wrong: Stolen cookies stay valid longer than expected or routes disagree on who is signed in.

## Role-based access control
Where to look: `src/lib/authorization/organization-policy.ts` — `assertMinimumMembershipRole()` is the central role ladder.
Also see: `src/lib/middleware/require-organization-access.ts` for where the role check is actually applied per request.
Risk if wrong: Members gain admin write access or admins lose legitimate actions during refactors.

## State transitions
Where to look: `src/services/project-service.ts` — `transitionOrganizationProjectStatus()` loads current state before writing new state.
Also see: `src/lib/authorization/organization-policy.ts#assertValidProjectStatusTransition()`.
Risk if wrong: Archived projects can silently re-enter active workflows and break audit assumptions.

## Audit logging
Where to look: `src/repositories/audit-log-repository.ts` — `createAuditLog()` is called from write services.
Also see: `src/services/invite-service.ts` and `src/services/project-service.ts` for the event-producing side.
Risk if wrong: Operational changes lose traceability and debugging becomes guesswork.

## Multi-tenancy
Where to look: `src/lib/middleware/require-organization-access.ts` resolves org access context, and `src/repositories/project-repository.ts` keeps every project query scoped by `organizationId`.
Also see: `src/repositories/invite-repository.ts` and `src/repositories/membership-repository.ts` for the same pattern on other tenant-owned tables.
Risk if wrong: One org can read or mutate another org's records.

## Platform admin override
Where to look: `src/lib/middleware/require-organization-access.ts` — the `canAcceptPlatformOverride()` branch elevates `effectiveRole` but still returns a concrete org context.
Also see: `src/lib/authorization/organization-policy.ts#canAcceptPlatformOverride()`.
Risk if wrong: Platform support tools accidentally bypass tenant filters entirely.

## Server-rendered read models
Where to look: `src/services/organization-service.ts` — `getOrganizationDashboard()` builds the dashboard data on the server.
Also see: `src/app/(app)/organizations/[slug]/page.tsx` for the page that consumes the read model.
Risk if wrong: Pages become query orchestration scripts instead of readable product surfaces.

