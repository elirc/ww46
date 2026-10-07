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

**Correction (order of steps 7 and 8):** the session row is written before the cookie. `signIn()` calls `buildSessionPayload()` (`src/services/auth-service.ts:51`), then `createSession()` (`:53-57`), then `setSessionCookie()` (`:59`). So if the database write fails, no cookie is set. Failure codes on this path: malformed JSON gives 500, a schema failure gives 400, and an unknown email or wrong password gives 401 (`:42`, `:48`).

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

**Correction (missing checks in step 3):** the service runs six checks, in this order, all before the transaction opens (`src/services/invite-service.ts:111-145`). The list above omits the status and email checks, which matter most:

| Order | Check | Line | Failure |
|---|---|---|---|
| 1 | actor exists | `:111-115` | 401 |
| 2 | invite exists in this organization | `:117-124` | 404 |
| 3 | invite is `PENDING` | `:126-128` | 409 |
| 4 | invite not expired | `:130-132` | 409 |
| 5 | invite email equals the actor's email (exact `!==`) | `:134-136` | 403 |
| 6 | actor is not already a member | `:138-145` | 409 |

Then the transaction (`:147-184`) creates the membership, marks the invite `ACCEPTED`, and appends the audit row. Because checks 3 and 6 are outside the transaction, two concurrent acceptances both pass them. The unique membership constraint stops the second one, and it surfaces as a 500 (check C7, run).

Request: Org member attempts to create a project and is rejected
1. `src/app/api/organizations/[organizationId]/projects/route.ts` — `POST()` calls `requireOrganizationAccess()` before it reaches project service code.
2. `src/lib/middleware/require-organization-access.ts` — `requireOrganizationAccess()` loads the membership with `findMembership()` and calls `assertMinimumMembershipRole()`.
3. `src/lib/authorization/organization-policy.ts` — `assertMinimumMembershipRole()` throws `HttpError(403, ...)` because the caller is below `ORG_ADMIN`.
4. `src/lib/http/api-response.ts` — `handleRouteError()` turns that `HttpError` into a JSON response.
5. Returns `403` with `{ error: { message } }`

Note: the body is never parsed on this path. The guard runs at `src/app/api/organizations/[organizationId]/projects/route.ts:43-46`, and `parseJsonBody()` comes after it at `:47`.

Request: Change a project's status
1. `src/app/api/organizations/[organizationId]/projects/[projectId]/route.ts` — `PATCH()` awaits params (`:19`) and calls `requireOrganizationAccess()` with `ORG_ADMIN` (`:20-23`).
2. `src/lib/http/parse-request.ts` — `parseJsonBody()` parses `{ status }` (`:24`), and `updateProjectStatusSchema` accepts only `DRAFT`, `ACTIVE` or `ARCHIVED` (`src/lib/validation/project-schemas.ts:24-30`).
3. `src/services/project-service.ts` — `transitionOrganizationProjectStatus()` re-checks `canManageProjects()` (`:91-93`).
4. `src/repositories/project-repository.ts` — `findProjectByIdScoped()` loads the project by `id` and `organizationId` (`:35-46`). Missing or other-tenant project gives 404 (`project-service.ts:100-102`).
5. `src/lib/authorization/organization-policy.ts` — `assertValidProjectStatusTransition()` refuses leaving `ARCHIVED` with 409 (`:52-55`).
6. `src/lib/db.ts` — `prisma.$transaction()` opens (`project-service.ts:106`).
7. `src/repositories/project-repository.ts` — `updateProjectStatus()` runs `updateMany()` filtered by `id` and `organizationId` (`:70-79`).
8. `project-service.ts` — the update result is kept as `transition` (`:107`). Unless `transition.count` is exactly 1, the service throws 409 "Project changed before this status transition could be applied." before any re-read or audit (`:116-118`).
9. `project-repository.ts` — `findProjectByIdScoped()` re-reads the row inside the transaction (`project-service.ts:120-126`). A missing row here throws 500 on purpose (`:128-131`).
10. `src/repositories/audit-log-repository.ts` — `createAuditLog()` appends `project.status_changed` with `{ from, to }` (`project-service.ts:133-146`). `from` is the status read in step 4, not the status at write time.
11. Returns `200` with the re-read project.

Steps 4 and 5 run before step 6, and step 7 does not filter on the old status. That is the race described in Finding 4 of `auth-and-permissions.md` (check C10, run). The count guard in step 8 does not catch it, because each competing write still matches exactly one row.

Request: Create an invite
1. `src/app/api/organizations/[organizationId]/invites/route.ts` — `POST()` calls `requireOrganizationAccess()` with `ORG_ADMIN` (`:43-46`).
2. `parseJsonBody()` with `createInviteSchema` (`:47`). The email is trimmed and lowercased, and the role must be `ORG_ADMIN` or `ORG_MEMBER` (`src/lib/validation/invite-schemas.ts:10-16`).
3. `src/services/invite-service.ts` — `createOrganizationInvite()` re-checks `canManageInvites()` (`:48-50`).
4. `src/repositories/invite-repository.ts` — `findPendingInviteByEmail()` looks for any `PENDING` row for that email in this organization (`:53-64`). Found gives 409 (`invite-service.ts:57-59`). Expired rows count, because the query ignores `expiresAt`.
5. `src/repositories/user-repository.ts` — `findUserByEmail()` (`invite-service.ts:61`). If the user exists and is already a member, 409 (`:63-72`).
6. `prisma.$transaction()` (`:74`): `createInvite()` with a fresh token and a 7-day expiry (`:75-85`), then `createAuditLog()` with `invite.created` (`:87-100`).
7. Returns `201` with the full invite row, including `token` (`invites/route.ts:55`).

Request: List projects as a member
1. `src/app/api/organizations/[organizationId]/projects/route.ts` — `GET()` calls `requireOrganizationAccess()` with `ORG_MEMBER` (`:23-26`).
2. `src/services/project-service.ts` — `listOrganizationProjects()` re-asserts `ORG_MEMBER` (`:27`).
3. `src/repositories/project-repository.ts` — `listProjectsByOrganization()` filters by `organizationId`, ordered by `updatedAt` descending, then `name` (`:10-21`).
4. Returns `200` with every project. There is no paging.

Request: Load a server-rendered organization page
1. `src/app/(app)/organizations/[slug]/layout.tsx` — `OrganizationLayout()` calls `getCurrentSessionUser()` (`:42`). Signed out: `redirect("/sign-in")` (`:44-46`).
2. `src/services/organization-service.ts` — `listOrganizationsForAppShell()` builds the sidebar list (`layout.tsx:49`).
3. `getOrganizationBySlugForUser()` resolves the slug through the user's own memberships (`layout.tsx:50-53`). A miss throws 404 inside the service (`organization-service.ts:37-39`), which the layout turns into `notFound()` through `.catch(() => null)` (`layout.tsx:53-57`).
4. The page itself repeats steps 1 and 3 (`page.tsx:19-33`), then calls `getOrganizationDashboard()` (`:35-38`).
5. `getOrganizationDashboard()` loads the membership a third time (`organization-service.ts:51-58`), then counts projects, loads the full member list to count it, and loads the last 8 audit rows in parallel (`:60-64`). The pending-invite count is loaded only for admins and owners (`:66-69`). Members see "Restricted" (`page.tsx:61-64`).

One dashboard request therefore resolves the session twice (layout and page) and the membership three times (layout, page, dashboard service). That is fine at this size and a candidate for `React.cache()` later. (by reading)

Request: Sign out from the UI
1. `src/app/(app)/organizations/[slug]/layout.tsx` — the "Sign out" button submits a form whose action is an inline server action (`:16-33`).
2. `src/services/auth-service.ts` — `signOut()` revokes the session row if a cookie is present (`:91-96`) and clears the cookie (`:98`).
3. `redirect("/sign-in")` (`layout.tsx:22`).

The REST route `POST /api/auth/sign-out` does the same work, but nothing in the UI calls it.

## Validation rules at the boundary

All request schemas, field by field. A failure in any of them is a `ZodError`, which becomes 400.

| Schema | Field | Rule | Line |
|---|---|---|---|
| `signInSchema` | `email` | trim, valid email, then lowercase | `src/lib/validation/auth-schemas.ts:10` |
| | `password` | at least 8 characters, no maximum | `:11` |
| `createInviteSchema` | `email` | trim, valid email, then lowercase | `src/lib/validation/invite-schemas.ts:11` |
| | `role` | `ORG_ADMIN` or `ORG_MEMBER` only | `:12-15` |
| `createProjectSchema` | `name` | trim, 3 to 80 characters | `src/lib/validation/project-schemas.ts:11` |
| | `code` | trim, 3 to 20 characters, uppercase, then only `A-Z`, `0-9` and `-` | `:12-20` |
| | `description` | trim, 10 to 500 characters | `:21` |
| `updateProjectStatusSchema` | `status` | `DRAFT`, `ACTIVE` or `ARCHIVED` | `:24-30` |

Details that matter:

- The `code` regex runs after the uppercase transform, so `acme-ops` is accepted and stored as `ACME-OPS`. A code with a space or an underscore is refused. This is the only behavior the shipped validation test checks (`tests/validation-boundary.test.ts:7-13`).
- The sign-in password rule means a stored password shorter than 8 characters could never be used. The seed password `demo12345` has 9.
- Zod objects strip unknown keys by default, so extra fields in a body (for example `organizationId` or `status` in a project create) are dropped before the service sees them. The service takes `organizationId` from the URL only (`projects/route.ts:48-55`). (by reading)
- The accept route has no body and no schema. Its inputs are the two path parameters, which are not validated beyond being strings. An unknown ID simply produces 404.

## Status code quick reference

| Code | Produced by |
|---|---|
| 200 | `ok()` (`src/lib/http/api-response.ts:11-13`) |
| 201 | `created()` (`:15-17`): sign-in, project create, invite create |
| 400 | `ZodError` (`:32-42`) |
| 401 | no or invalid session (`auth-service.ts:85`), bad credentials (`:42`, `:48`), actor missing during accept (`invite-service.ts:114`) |
| 403 | role too low (`organization-policy.ts:28`), service re-checks (`invite-service.ts:49`, `project-service.ts:40`, `:92`), invite email mismatch (`invite-service.ts:135`) |
| 404 | not a member or no such org (`require-organization-access.ts:42`, `:55`), project not in this org (`project-service.ts:101`), invite not in this org (`invite-service.ts:123`) |
| 409 | archived transition (`organization-policy.ts:54`), status update matched no row (`project-service.ts:117`), duplicate project code (`project-service.ts:77`), pending invite exists (`invite-service.ts:58`), already a member (`:70`, `:144`), invite not pending or expired (`:127`, `:131`) |
| 500 | anything unmapped: malformed JSON, unmapped `P2002`, the deliberate reload failure at `project-service.ts:130` |

