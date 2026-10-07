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

**Correction (scope of the override):** the override is reachable from the API only. Every server-rendered page under `src/app/(app)/organizations/[slug]/` resolves the organization with `getOrganizationBySlugForUser()` (`src/services/organization-service.ts:31-45`), which reads `Membership` by `userId` and `slug` (`src/repositories/organization-repository.ts:35-50`). There is no platform-admin branch there, so a platform admin who is not a member gets `notFound()` from the layout (`src/app/(app)/organizations/[slug]/layout.tsx:50-57`). The seeded platform admin (`platform@starter.test`, `prisma/seed.ts:62-67`) has no memberships at all, so after sign-in `src/app/page.tsx:9-16` finds no first organization and shows the landing page again. (by reading)

**Note:** the guard returns `isPlatformOverride` (`require-organization-access.ts:34`, `:50`), but no caller reads it. Audit rows written during an override (for example `project.created` in `src/services/project-service.ts:55-68`) record the platform admin as `actorUserId` with nothing that marks the write as an override.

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

**Precision:** two `Membership` queries are deliberately user-scoped rather than organization-scoped, because they answer "which organizations does this user belong to": `listOrganizationsForUser()` (`src/repositories/organization-repository.ts:9-24`, `where: { userId }`) and `findOrganizationBySlugForUser()` (`:35-50`, `userId` plus `organization.slug`). Both are keyed on the signed-in user's own ID, so they cannot return another user's memberships. The rule above holds for every query that takes an ID from the URL. (by reading)

**Checks (run):** the cross-tenant pairs were executed against the real guard, services and repositories with an in-memory Prisma fake (see `docs/learning/testing-rationale.md`, "Checks that were run"):
- C4: an Acme admin calling the status transition with Acme's `organizationId` and a Globex `projectId` gets 404, and the Globex project is unchanged.
- C5: accepting a Globex invite through Acme's `organizationId` gets 404 and creates no membership.
- C3: a signed-in non-member gets 404, not 403, for another organization.

## Role summary

`ORG_MEMBER`
Can read the organization dashboard, member directory, and project list.

`ORG_ADMIN`
Can do everything a member can do, plus create invites, list invites, create projects, and change project status. An admin can invite another `ORG_ADMIN`: `createInviteSchema` allows `ORG_ADMIN` and `ORG_MEMBER` (`src/lib/validation/invite-schemas.ts:12-15`), and the service does not cap the invited role below the actor's role (check C14, run). Nobody can invite an `ORG_OWNER`, because the schema enum excludes it.

`ORG_OWNER`
Same effective permissions as admin in this starter, but the role is kept separate in `prisma/schema.prisma` and `src/lib/authorization/organization-policy.ts` so ownership-specific rules can be added later.

`PLATFORM_ADMIN`
Lives outside the org-role ladder. The override exists only in `src/lib/middleware/require-organization-access.ts`.

## Inside the session guard

`requireSession()` (`src/lib/middleware/require-session.ts:9-11`) is a one-line wrapper over `requireCurrentSessionUser()` (`src/services/auth-service.ts:81-89`). The real work is `getCurrentSessionUser()` (`:64-79`):

1. Read the `starter_session` cookie (`src/lib/auth/session.ts:12`, `:57-60`). No cookie means `null`.
2. Hash the raw cookie value with SHA-256 (`session.ts:20-22`) and look it up with `findValidSessionByTokenHash()` (`src/repositories/session-repository.ts:18-41`). The query requires `revokedAt: null` and `expiresAt > now`. So expired and revoked sessions are filtered in the repository, not by each caller.
3. If no row matches, clear the cookie (`auth-service.ts:73-76`) and return `null`.
4. Otherwise return a `SessionUser` with four fields only: `id`, `email`, `name`, `platformRole` (`auth-service.ts:24-36`). The password hash never leaves `signIn()`.

`requireCurrentSessionUser()` turns `null` into `HttpError(401, "You must sign in first.")` (`auth-service.ts:85`).

There is no fallback identity. A request with no cookie, or with a cookie that does not match a live session, gets 401 from every API route that calls the guard. The "headerless admin" pattern (falling back to a privileged user when no credential is present) does not exist here. (by reading; C3 shows the guard's 401 path with a null session, run)

### Session token facts

| Property | Value | Where |
|---|---|---|
| Raw token | 32 random bytes, hex (64 chars) | `src/lib/auth/session.ts:25` |
| Stored form | SHA-256 hex of the raw token | `session.ts:20-22`, `schema.prisma:55` (`tokenHash @unique`) |
| Lifetime | `SESSION_TTL_HOURS`, default 168 (7 days) | `src/lib/env.ts:11`, `session.ts:30` |
| Cookie flags | `httpOnly`, `sameSite: "lax"`, `secure` only in production, `path: "/"`, `expires` equal to the session expiry | `session.ts:37-43` |
| Revocation | `signOut()` sets `revokedAt` on the matching row, then clears the cookie | `auth-service.ts:91-99`, `session-repository.ts:43-56` |
| Cleanup | none. Expired and revoked rows stay in `Session` forever | no delete query exists in `session-repository.ts` |

### Sign-in failure behavior

`signIn()` returns the same message for "no such user" and "wrong password" (`auth-service.ts:42`, `:48`), both as 401. The response body does not reveal whether the email exists. The timing can: the unknown-email path returns before `bcrypt.compare()` runs (`:41-43`), so it answers faster than a wrong-password attempt. There is no rate limit or lockout on `POST /api/auth/sign-in`. (by reading)

Emails are compared after `signInSchema` trims and lowercases the input (`src/lib/validation/auth-schemas.ts:10`). The lookup itself is exact (`findUserByEmail`, `src/repositories/user-repository.ts:17-22`). A `User` row stored with uppercase letters could never sign in. The seed only writes lowercase emails (`prisma/seed.ts:43-63`), and there is no sign-up route, so this cannot happen with the shipped code.

## Inside `requireOrganizationAccess()`

`src/lib/middleware/require-organization-access.ts:17-56`, in order:

| Step | Line | Outcome |
|---|---|---|
| Resolve the session | `:21` | 401 if signed out (from `requireCurrentSessionUser()`) |
| Look up `Membership` by the compound key `(organizationId, userId)` | `:22-25` | uses `findMembership()` (`membership-repository.ts:9-28`) |
| Member found, role too low | `:27-28` | 403 "You do not have permission to perform this action." (`organization-policy.ts:28`) |
| Member found, role sufficient | `:30-35` | returns `{ sessionUser, organization, effectiveRole: membership.role, isPlatformOverride: false }` |
| Not a member, `PLATFORM_ADMIN`, org missing | `:38-43` | 404 "Organization not found." |
| Not a member, `PLATFORM_ADMIN`, org exists | `:46-51` | returns `effectiveRole: ORG_OWNER`, `isPlatformOverride: true` |
| Not a member, normal user | `:55` | 404 "Organization not found." |

The 404 for non-members is intentional (comment at `:54`). It hides whether an organization ID exists. Members with too little role get 403, which is fine because they already know the organization exists.

Each row of this table was executed in check C3 (run).

## Route-by-route gates

| Handler | Guard | Minimum role | Service-level re-check | File |
|---|---|---|---|---|
| `POST /api/auth/sign-in` | none (public) | n/a | credentials in `signIn()` | `src/app/api/auth/sign-in/route.ts:12-20` |
| `POST /api/auth/sign-out` | none | n/a | revokes only if a cookie is present | `src/app/api/auth/sign-out/route.ts:10-17` |
| `GET /api/me` | none | n/a | returns `{ data: null }` with 200 when signed out | `src/app/api/me/route.ts:11-17` |
| `GET /api/organizations` | `requireSession()` | signed in | user-scoped query | `src/app/api/organizations/route.ts:11-19` |
| `GET /api/organizations/[organizationId]/members` | `requireOrganizationAccess` | `ORG_MEMBER` | `assertMinimumMembershipRole(.., ORG_MEMBER)` (`membership-service.ts:15`) | `members/route.ts:18-21` |
| `GET .../projects` | `requireOrganizationAccess` | `ORG_MEMBER` | `assertMinimumMembershipRole(.., ORG_MEMBER)` (`project-service.ts:27`) | `projects/route.ts:23-26` |
| `POST .../projects` | `requireOrganizationAccess` | `ORG_ADMIN` | `canManageProjects()` (`project-service.ts:39-41`) | `projects/route.ts:43-46` |
| `PATCH .../projects/[projectId]` | `requireOrganizationAccess` | `ORG_ADMIN` | `canManageProjects()` (`project-service.ts:91-93`) plus scoped lookup | `projects/[projectId]/route.ts:20-23` |
| `GET .../invites` | `requireOrganizationAccess` | `ORG_ADMIN` | `assertMinimumMembershipRole(.., ORG_ADMIN)` (`invite-service.ts:37`) | `invites/route.ts:23-26` |
| `POST .../invites` | `requireOrganizationAccess` | `ORG_ADMIN` | `canManageInvites()` (`invite-service.ts:48-50`) | `invites/route.ts:43-46` |
| `POST .../invites/[inviteId]/accept` | `requireSession()` only | signed in | scoped lookup, status, expiry, email, existing membership (`invite-service.ts:111-145`) | `accept/route.ts:17` |

Every tenant route checks access before it parses the body. So a member who sends malformed JSON to an admin-only route gets 403, not 400 or 500.

The accept route cannot use `requireOrganizationAccess()`, because the caller is by definition not a member yet. Its tenant check is the scoped invite lookup instead.

The service-level re-checks are redundant today: every route passes `access.effectiveRole`, which the guard has already compared against the same or a higher minimum. They matter only if a service is called from somewhere other than these routes, which does not happen yet.

## Unused or half-used authorization pieces

| Item | Where | Status |
|---|---|---|
| `canViewOrganization()` | `src/lib/authorization/organization-policy.ts:40-42` | no callers |
| `isPlatformOverride` | `require-organization-access.ts:34`, `:50` | returned, never read |
| `InviteStatus.REVOKED`, `InviteStatus.EXPIRED` | `prisma/schema.prisma:28-29` | no code writes either value |
| `Invite.token` | `prisma/schema.prisma:98` | generated (`invite-service.ts:29-31`), never read by any lookup |
| `POST /api/auth/sign-out` | `src/app/api/auth/sign-out/route.ts` | the UI signs out with a server action in the layout instead (`layout.tsx:16-33`) |
| `GET /api/me` | `src/app/api/me/route.ts` | no client calls it |

The client components keep their own copies of the role checks: `canManageInvites()` in `src/components/organizations/member-access-panel.tsx:13-15` and `canManageProjects()` in `src/components/projects/project-workspace.tsx:20-22`. They only decide what to render, and today they agree with the server policy. They are not imported from the policy file because that file imports `@prisma/client` (see `src/lib/contracts/frontend-types.ts:1-6` for the reason).

## Findings

Each finding has evidence and a fix sketch. "Run" means it was reproduced with the scratch harness described in `docs/learning/testing-rationale.md`.

1. **Expired invites never leave `PENDING`, and they block re-inviting the same email.** No code writes `EXPIRED` (see the table above). `findPendingInviteByEmail()` filters on `status: PENDING` only, not on `expiresAt` (`src/repositories/invite-repository.ts:53-64`). So once an invite expires, acceptance returns 409 "This invite has expired." (`invite-service.ts:130-132`), and a new invite for the same email returns 409 "A pending invite already exists for that email." (`:57-59`). The admin has no revoke route. That email can never be invited again. (run, C9) Fix: add `expiresAt: { gt: new Date() }` to the pending lookup, or flip stale rows to `EXPIRED` before checking, and add a revoke endpoint.
2. **Concurrent acceptance by the same user returns 500 for the loser.** All acceptance checks run before the transaction (`invite-service.ts:111-145`). Two simultaneous requests both pass. The first `createMembership()` wins. The second violates `@@unique([organizationId, userId])` (`schema.prisma:88`), Prisma raises `P2002`, and nothing maps it, so `handleRouteError()` returns 500 (`src/lib/http/api-response.ts:44-53`). The unique constraint does prevent a duplicate membership, which is the important part. (run, C7) Fix: catch `P2002` in `acceptOrganizationInvite()` and return 409, and make the invite update conditional (`where: { id, organizationId, status: PENDING }`, then require `count === 1`).
3. **Duplicate pending invites are possible under concurrency.** The "already pending" check is a read followed by a separate write (`invite-service.ts:52-59`, then `:74-103`). The schema has only a non-unique index on `(organizationId, email)` (`schema.prisma:110`). Two admins inviting the same email at the same moment both succeed. (run, C8) Impact is small: the second invite becomes acceptable-but-useless once the first is accepted, because acceptance re-checks membership (`:138-145`). Fix: a partial unique index on pending invites (Postgres) or a transaction that re-checks inside it.
4. **Project status checks run outside the transaction.** `transitionOrganizationProjectStatus()` reads the project and validates the transition (`src/services/project-service.ts:95-104`) before opening the transaction (`:106`), and `updateProjectStatus()` updates by `id` and `organizationId` with no `status` condition (`src/repositories/project-repository.ts:70-79`). Concurrent "archive" and "activate" requests on a `DRAFT` project can both pass, and the later write wins. The run reproduced an archived project ending up `ACTIVE`, with two audit rows that both claim `from: DRAFT`. (run, C10) The service now checks `transition.count !== 1` and throws 409 (`src/services/project-service.ts:116-118`), but that check does not close this race: both concurrent writes still match one row, so both see `count === 1`. Remaining fix: put the current status in the update filter (`where: { id, organizationId, status: project.status }`). The existing count check then turns the losing write into a 409.
5. **The invite token is unused and is returned to admins.** Acceptance is by `inviteId` in the URL, not by token. `listInvitesByOrganization()` has no `select`, so the token comes back in `GET .../invites` (`invite-repository.ts:14-38`), and `POST .../invites` returns the whole created row (`invites/route.ts:55`). (run, C13) The token cannot be used for anything today, so this is dead data rather than a leak. If a token-based accept link is ever added, remove the token from these responses first.
6. **Acceptance status codes leak invite state to a non-invitee.** The status check (`invite-service.ts:126-128`) and expiry check (`:130-132`) run before the email check (`:134-136`). A signed-in stranger who knows an `organizationId` and `inviteId` learns whether the invite is pending (403), accepted or expired (409), or missing (404). (run, C6) IDs are cuids, so guessing them is impractical. Fix: check the email first and return 404 for any invite that is not addressed to the caller.
7. **Malformed JSON returns 500.** `parseJsonBody()` calls `request.json()` (`src/lib/http/parse-request.ts:13`). A body that is not JSON throws `SyntaxError`, which is neither `HttpError` nor `ZodError`, so it falls through to 500 (`api-response.ts:44-53`). Schema failures do map to 400 (`:32-42`). (run, C12, with a stand-in `ZodError` class because zod is not installed in the scratch copy) Fix: wrap `request.json()` and throw `HttpError(400, "Malformed JSON body.")`.
8. **Platform admin override is API-only and unmarked.** See the correction under "Platform admin override". (by reading)

## Debugging scenarios

- **"Every API call returns 401 right after `pnpm db:reset`."** The browser still holds a cookie for a session row that the reset deleted. API routes clear it and return 401, so signing in again fixes it. If a server-rendered page hits the stale cookie first, see the next item.
- **"A page crashes with a cookies error instead of redirecting to sign-in."** `getCurrentSessionUser()` calls `clearSessionCookie()` when the cookie does not match a live session (`auth-service.ts:73-76`). Pages and layouts call `getCurrentSessionUser()` during render (for example `src/app/page.tsx:7`, `layout.tsx:42`). Next.js only allows cookie writes in Server Actions and Route Handlers, so this path is expected to throw during a Server Component render. (by reading; not executed here because Next.js is not installed) Fix: give pages a read-only variant that returns `null` without clearing, and leave clearing to route handlers.
- **"Member gets 403 creating a project, admin gets 201."** Expected. See the route table.
- **"Admin of Acme gets 404 on a Globex project ID."** Expected. The project lookup is scoped (`project-repository.ts:35-46`). Check that the URL's `organizationId` is the project's organization.
- **"The platform admin sees the landing page after signing in."** Expected with the seed. The platform admin has no memberships, and the pages have no override path. Use the API with the platform admin's cookie instead.
- **"Re-inviting someone returns 409 even though their invite expired."** Finding 1.
- **"Double-clicking an accept button returns 500 once."** Finding 2. There is no accept button in the shipped UI. This shows up with scripted or repeated API calls.

