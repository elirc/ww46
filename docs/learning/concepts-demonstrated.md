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

## How well each concept is actually implemented

The list above says where each concept lives. This section says how complete it is, with evidence. "Run" means reproduced by the scratch checks described in `docs/learning/testing-rationale.md`.

| Concept | Status | Evidence |
|---|---|---|
| Service layer | solid | every write route calls exactly one service function; no route touches a repository directly |
| Repository pattern | solid | every Prisma model query is in `src/repositories/`; services only call `prisma.$transaction()`; `prisma/seed.ts` is a script and queries directly |
| Zod validation boundary | solid for shape, incomplete for transport | schemas run before services; malformed JSON is not covered and returns 500 (check C12, run) |
| Auth/session flow | solid | hashed tokens, server-side revocation, expiry filtered in the repository (`src/repositories/session-repository.ts:22-29`) |
| Role-based access control | solid | guard plus service re-checks; ladder verified (checks C1 and C3, run) |
| State transitions | rule correct, enforcement racy | `ARCHIVED` is terminal (check C2, run); the check runs before the transaction (check C10, run) |
| Audit logging | present on all four writes | `invite.created`, `invite.accepted`, `project.created`, `project.status_changed`; sign-in, sign-out and failed attempts are not logged |
| Multi-tenancy | solid on every ID-bearing query | checks C4 and C5 (run) |
| Platform admin override | API only | pages have no override path (by reading) |
| Server-rendered read models | solid | the dashboard page renders only what `getOrganizationDashboard()` returns |

## Transactions

Where to look: `src/services/invite-service.ts:74-103` and `:147-184`, and `src/services/project-service.ts:44-71` and `:106-149`.
What it shows: each business write and its audit row commit together. Repository functions take an optional `db: DatabaseClient` argument (for example `src/repositories/project-repository.ts:55`) so the service can pass the transaction client `tx` down.
What it does not show: checks inside the transaction. Every service reads and validates first, then opens the transaction for the writes only. That is why the race findings exist.
Risk if wrong: a write lands without its audit row, or a check passes on data that changes before the write.

## Database constraints as the last line of defense

Where to look: `prisma/schema.prisma:88` (`Membership` unique) and `:124` (`Project` unique per organization).
What it shows: when application checks are bypassed by concurrency, the database still refuses the bad row. The membership constraint is what kept a double acceptance down to one membership in check C7 (run).
What it does not show: friendly errors in every case. `createOrganizationProject()` maps `P2002` to 409 (`src/services/project-service.ts:72-81`). `acceptOrganizationInvite()` does not, so the same kind of violation becomes a 500.
Risk if wrong: either duplicate rows (no constraint) or confusing 500s (constraint without mapping).

## Not-found instead of forbidden

Where to look: `src/lib/middleware/require-organization-access.ts:54-55`, and the scoped lookups in `project-service.ts:100-102` and `invite-service.ts:122-124`.
What it shows: a caller outside an organization cannot tell "does not exist" from "not yours". Both give 404.
Where it is incomplete: invite acceptance checks status and expiry before the email, so a stranger with a valid invite ID can tell pending (403) from accepted or expired (409) (check C6, run).
Risk if wrong: attackers can enumerate which tenants, projects or invites exist.

## Browser-safe contracts

Where to look: `src/lib/contracts/frontend-types.ts`.
What it shows: client components use string-literal copies of `MembershipRole` and `ProjectStatus` instead of importing `@prisma/client` into the browser bundle.
Cost: the values are duplicated, so a schema change must update both places. Nothing checks that they agree.

## Exercises

1. **Spot the concept.** Open `src/services/project-service.ts`. Mark which lines are authorization, which are business rules, which are persistence, and which are audit. Expected: authorization at `:39-41` and `:91-93`; business rule at `:104`; persistence at `:45-53` and `:107-114`, plus the re-read at `:120-126`; the update-count guard at `:116-118`; audit at `:55-68` and `:133-146`; error translation at `:72-81`.
2. **Find the missing concept.** Which write in the codebase has no audit row? Expected: none of the four API writes are missing one. Sign-in and sign-out write sessions but no audit rows, and the seed writes two `organization.seeded` rows directly (`prisma/seed.ts:218-238`).
3. **Break and observe.** In a scratch copy, remove `organizationId` from `findProjectByIdScoped()`. Which shipped test fails? Expected: `tests/tenant-isolation.test.ts`, and only that one. Then remove `organizationId` from `updateProjectStatus()` instead. Expected: no shipped test fails, because nothing pins that query.

