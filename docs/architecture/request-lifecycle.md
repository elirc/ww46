# Request Lifecycle

Request: Sign in with email and password
1. `src/app/api/auth/sign-in/route.ts` — `POST()` receives the request and calls `parseJsonBody()`.
2. `src/lib/http/parse-request.ts` — `parseJsonBody()` parses JSON and passes the body to `signInSchema`.
3. `src/lib/validation/auth-schemas.ts` — `signInSchema.parse()` validates email shape and password length.
4. `src/services/auth-service.ts` — `signIn()` owns credential verification and session orchestration.
5. `src/repositories/user-repository.ts` — `findUserByEmail()` loads the user by email.
6. `src/lib/auth/password.ts` — `verifyPassword()` checks the bcrypt hash.
7. `src/lib/auth/session.ts` — `buildSessionPayload()` creates the raw token and hashed token, then `setSessionCookie()` writes the cookie.
8. `src/repositories/session-repository.ts` — `createSession()` persists the hashed token and expiration.
9. Returns `201` with `{ data: { id, email, name, platformRole } }`

Request: Create a project inside one organization
1. `src/app/api/organizations/[organizationId]/projects/route.ts` — `POST()` resolves `organizationId` and calls `requireOrganizationAccess()`.
2. `src/lib/middleware/require-organization-access.ts` — `requireOrganizationAccess()` verifies the session, loads membership, and checks the minimum org role.
3. `src/lib/http/parse-request.ts` — `parseJsonBody()` parses the JSON body.
4. `src/lib/validation/project-schemas.ts` — `createProjectSchema.parse()` normalizes and validates `name`, `code`, and `description`.
5. `src/services/project-service.ts` — `createOrganizationProject()` applies business rules and opens a transaction.
6. `src/repositories/project-repository.ts` — `createProject()` inserts the tenant-owned row with `organizationId`.
7. `src/repositories/audit-log-repository.ts` — `createAuditLog()` appends `project.created`.
8. Returns `201` with `{ data: { id, organizationId, name, code, description, status, createdAt, updatedAt } }`

Request: Accept a pending invite
1. `src/app/api/organizations/[organizationId]/invites/[inviteId]/accept/route.ts` — `POST()` resolves params and calls `requireSession()`.
2. `src/lib/middleware/require-session.ts` — `requireSession()` verifies the signed-in user through `requireCurrentSessionUser()`.
3. `src/services/invite-service.ts` — `acceptOrganizationInvite()` loads the caller, scoped invite, membership, and expiration state.
4. `src/repositories/user-repository.ts` — `findUserById()` loads the signed-in actor.
5. `src/repositories/invite-repository.ts` — `findInviteByIdScoped()` loads the invite by both `inviteId` and `organizationId`.
6. `src/repositories/membership-repository.ts` — `findMembership()` confirms the user is not already a member.
7. `src/repositories/membership-repository.ts` — `createMembership()` inserts the new org membership inside the transaction.
8. `src/repositories/invite-repository.ts` — `updateInviteStatus()` marks the invite as `ACCEPTED` using a scoped `organizationId` filter.
9. `src/repositories/audit-log-repository.ts` — `createAuditLog()` appends `invite.accepted`.
10. Returns `200` with `{ data: membership }`

Request: Org member attempts to create a project and is rejected
1. `src/app/api/organizations/[organizationId]/projects/route.ts` — `POST()` calls `requireOrganizationAccess()` before it reaches project service code.
2. `src/lib/middleware/require-organization-access.ts` — `requireOrganizationAccess()` loads the membership with `findMembership()` and calls `assertMinimumMembershipRole()`.
3. `src/lib/authorization/organization-policy.ts` — `assertMinimumMembershipRole()` throws `HttpError(403, ...)` because the caller is below `ORG_ADMIN`.
4. `src/lib/http/api-response.ts` — `handleRouteError()` turns that `HttpError` into a JSON response.
5. Returns `403` with `{ error: { message } }`

