# Auth And Permissions

## Auth flow

Sign-in starts in `src/app/api/auth/sign-in/route.ts` in `POST()`. The request body is parsed in `src/lib/http/parse-request.ts` by `parseJsonBody()` and validated by `src/lib/validation/auth-schemas.ts` with `signInSchema`.

Credential verification lives in `src/services/auth-service.ts` inside `signIn()`. That function calls `src/repositories/user-repository.ts#findUserByEmail()`, compares the password with `src/lib/auth/password.ts#verifyPassword()`, creates an opaque token in `src/lib/auth/session.ts#buildSessionPayload()`, persists the hashed token with `src/repositories/session-repository.ts#createSession()`, and writes the cookie with `src/lib/auth/session.ts#setSessionCookie()`.

Session lookup lives in `src/services/auth-service.ts#getCurrentSessionUser()`. It reads the raw cookie via `src/lib/auth/session.ts#getSessionCookie()`, hashes it with `src/lib/auth/session.ts#hashSessionToken()`, and looks up a live session with `src/repositories/session-repository.ts#findValidSessionByTokenHash()`.

Route-level auth enforcement uses `src/lib/middleware/require-session.ts#requireSession()`, which delegates to `src/services/auth-service.ts#requireCurrentSessionUser()`. That means routes reject unauthenticated callers before business logic runs.

## Roles

Platform role is stored on `prisma/schema.prisma` in `model User.platformRole`. The values are defined in the `PlatformRole` enum and are consumed in `src/lib/authorization/organization-policy.ts#canAcceptPlatformOverride()`.

Organization role is stored on `prisma/schema.prisma` in `model Membership.role`. The values are defined in the `MembershipRole` enum and ranked centrally in `src/lib/authorization/organization-policy.ts` via `membershipRank`, `hasMinimumMembershipRole()`, and `assertMinimumMembershipRole()`.

## Where authorization is enforced

Project create and update routes call `src/lib/middleware/require-organization-access.ts#requireOrganizationAccess()` from `src/app/api/organizations/[organizationId]/projects/route.ts` and `src/app/api/organizations/[organizationId]/projects/[projectId]/route.ts`. The guard resolves the signed-in user, loads the membership through `src/repositories/membership-repository.ts#findMembership()`, and rejects callers below the required role with `assertMinimumMembershipRole()`.

Invite list and create routes use the same guard in `src/app/api/organizations/[organizationId]/invites/route.ts`, then `src/services/invite-service.ts#createOrganizationInvite()` performs an additional business-level check with `canManageInvites()`. That second check matters because service functions are part of the durable rule set, not just the HTTP rule set.

Member listing is enforced in `src/app/api/organizations/[organizationId]/members/route.ts` and `src/services/membership-service.ts#listOrganizationMembers()`. The route resolves org access, and the service reasserts the minimum member role.

Project status transition safety is enforced in `src/services/project-service.ts#transitionOrganizationProjectStatus()`. The service loads the current record through `src/repositories/project-repository.ts#findProjectByIdScoped()` and rejects invalid transitions with `src/lib/authorization/organization-policy.ts#assertValidProjectStatusTransition()`.

## Platform admin override

`src/lib/middleware/require-organization-access.ts#requireOrganizationAccess()` contains the only platform override path. If the user is `PLATFORM_ADMIN`, the guard loads the org with `src/repositories/organization-repository.ts#findOrganizationById()` and returns `effectiveRole: ORG_OWNER`.

The important design detail is the senior note in that same file: platform override does not remove tenant scoping. The request still carries a concrete `organizationId`, and repository calls still filter by that value.

## Tenant isolation

Tenant isolation is enforced at the repository layer, not only in middleware.

Examples:

- `src/repositories/project-repository.ts#listProjectsByOrganization()` filters by `organizationId`.
- `src/repositories/project-repository.ts#findProjectByIdScoped()` filters by both `id` and `organizationId`.
- `src/repositories/project-repository.ts#updateProjectStatus()` uses `updateMany()` with both `id` and `organizationId`.
- `src/repositories/invite-repository.ts#findInviteByIdScoped()` filters by both `id` and `organizationId`.
- `src/repositories/invite-repository.ts#updateInviteStatus()` uses `updateMany()` with both `inviteId` and `organizationId`.
- `src/repositories/membership-repository.ts#listMembersByOrganization()` filters by `organizationId`.

This is the core multi-tenant rule in the codebase: every Prisma query touching tenant-owned tables carries `organizationId`, even when the route already verified membership.

## Role summary

`ORG_MEMBER`
Can read the organization dashboard, member directory, and project list.

`ORG_ADMIN`
Can do everything a member can do, plus create invites, list invites, create projects, and change project status.

`ORG_OWNER`
Same effective permissions as admin in this starter, but the role is kept separate in `prisma/schema.prisma` and `src/lib/authorization/organization-policy.ts` so ownership-specific rules can be added later.

`PLATFORM_ADMIN`
Lives outside the org-role ladder. The override exists only in `src/lib/middleware/require-organization-access.ts`.

