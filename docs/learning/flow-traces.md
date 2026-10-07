# Flow Traces

## Flow: Sign in and create a session
1. `src/components/auth/sign-in-form.tsx` — submit handler calls `fetcher("/api/auth/sign-in", ...)`.
2. `src/lib/fetcher.ts` — `fetcher()` sends JSON and unwraps the `{ data }` response contract.
3. `src/app/api/auth/sign-in/route.ts` — `POST()` receives the request.
4. `src/lib/http/parse-request.ts` — `parseJsonBody()` parses the JSON body.
5. `src/lib/validation/auth-schemas.ts` — `signInSchema.parse()` validates credentials shape.
6. `src/services/auth-service.ts` — `signIn()` orchestrates the auth flow.
7. `src/repositories/user-repository.ts` — `findUserByEmail()` loads the user.
8. `src/lib/auth/password.ts` — `verifyPassword()` checks the password hash.
9. `src/lib/auth/session.ts` — `buildSessionPayload()` creates the token and `setSessionCookie()` writes the cookie.
10. `src/repositories/session-repository.ts` — `createSession()` persists the hashed token.
11. Returns `201` with the shaped session user.

**Correction (steps 9 and 10):** `createSession()` runs before `setSessionCookie()` (`src/services/auth-service.ts:53-59`). The token is built first, the hashed row is saved, and only then is the raw token written to the cookie. After the 201, the form calls `router.push("/")` and `router.refresh()` (`src/components/auth/sign-in-form.tsx:34-35`), and `src/app/page.tsx:9-16` redirects to the first organization in name order.

## Flow: Create a project in Acme
1. `src/components/projects/project-workspace.tsx` — form submit calls `useCreateProject()`.
2. `src/hooks/use-projects.ts` — `useCreateProject()` fires `POST /api/organizations/[organizationId]/projects`.
3. `src/app/api/organizations/[organizationId]/projects/route.ts` — `POST()` resolves the org and calls `requireOrganizationAccess()`.
4. `src/lib/middleware/require-organization-access.ts` — `requireOrganizationAccess()` verifies session and org role.
5. `src/lib/http/parse-request.ts` — `parseJsonBody()` parses the body.
6. `src/lib/validation/project-schemas.ts` — `createProjectSchema.parse()` normalizes `code`.
7. `src/services/project-service.ts` — `createOrganizationProject()` enforces project-create permissions and opens a transaction.
8. `src/repositories/project-repository.ts` — `createProject()` writes the tenant-owned row with `organizationId`.
9. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `project.created`.
10. Returns `201` with the new project record.

## Flow: Member is rejected when trying to create a project
1. `src/components/projects/project-workspace.tsx` — a member could still forge the request even if the UI hides the button.
2. `src/hooks/use-projects.ts` — `useCreateProject()` sends `POST /api/organizations/[organizationId]/projects`.
3. `src/app/api/organizations/[organizationId]/projects/route.ts` — `POST()` calls `requireOrganizationAccess()`.
4. `src/lib/middleware/require-organization-access.ts` — `requireOrganizationAccess()` loads membership through `findMembership()`.
5. `src/lib/authorization/organization-policy.ts` — `assertMinimumMembershipRole()` throws `HttpError(403, ...)`.
6. `src/lib/http/api-response.ts` — `handleRouteError()` returns JSON error output.
7. Returns `403` with `{ error: { message } }`.

## Flow: Accept an invite
1. `src/app/api/organizations/[organizationId]/invites/[inviteId]/accept/route.ts` — `POST()` resolves params and calls `requireSession()`.
2. `src/lib/middleware/require-session.ts` — `requireSession()` delegates to `requireCurrentSessionUser()`.
3. `src/services/invite-service.ts` — `acceptOrganizationInvite()` owns the workflow.
4. `src/repositories/user-repository.ts` — `findUserById()` loads the signed-in actor.
5. `src/repositories/invite-repository.ts` — `findInviteByIdScoped()` loads the invite by `inviteId` and `organizationId`.
6. `src/repositories/membership-repository.ts` — `findMembership()` confirms the user is not already in the org.
7. `src/lib/db.ts` — `prisma.$transaction()` opens the transaction.
8. `src/repositories/membership-repository.ts` — `createMembership()` writes the membership.
9. `src/repositories/invite-repository.ts` — `updateInviteStatus()` marks the invite as accepted.
10. `src/repositories/audit-log-repository.ts` — `createAuditLog()` records `invite.accepted`.
11. Returns `200` with the membership.

**Correction (between steps 5 and 6):** the service also checks that the invite is `PENDING` (`src/services/invite-service.ts:126-128`, 409), that it has not expired (`:130-132`, 409), and that the invite email equals the signed-in user's email (`:134-136`, 403). The email check is the one the guided reading path calls out as the thing a junior would miss, so it belongs in the trace. There is also no UI step 0: no page or component calls this route.

## Flow: Archived project reactivation is rejected
1. `src/app/api/organizations/[organizationId]/projects/[projectId]/route.ts` — `PATCH()` validates `status`. (**Correction:** `PATCH()` calls the access guard first, at `:20-23`, and validates second, at `:24`. Steps 2 and 3 below are in the right order.)
2. `src/lib/middleware/require-organization-access.ts` — `requireOrganizationAccess()` enforces admin access.
3. `src/lib/validation/project-schemas.ts` — `updateProjectStatusSchema.parse()` validates the new status.
4. `src/services/project-service.ts` — `transitionOrganizationProjectStatus()` loads the current project.
5. `src/repositories/project-repository.ts` — `findProjectByIdScoped()` returns the current project row.
6. `src/lib/authorization/organization-policy.ts` — `assertValidProjectStatusTransition()` rejects `ARCHIVED -> ACTIVE`.
7. `src/lib/http/api-response.ts` — `handleRouteError()` maps the `HttpError`.
8. Returns `409` with `{ error: { message } }`.

## Flow: Load the organization dashboard shell
1. `src/app/page.tsx` — `Home()` checks `getCurrentSessionUser()` and redirects to the first org.
2. `src/app/(app)/organizations/[slug]/layout.tsx` — `OrganizationLayout()` loads the session user and shell org list.
3. `src/services/auth-service.ts` — `getCurrentSessionUser()` loads the user from the session cookie.
4. `src/services/organization-service.ts` — `listOrganizationsForAppShell()` and `getOrganizationBySlugForUser()` resolve shell data.
5. `src/app/(app)/organizations/[slug]/page.tsx` — `OrganizationDashboardPage()` calls `getOrganizationDashboard()`.
6. `src/services/organization-service.ts` — `getOrganizationDashboard()` assembles stats and recent audit logs.
7. `src/repositories/project-repository.ts` — `countProjectsByOrganization()` loads project count.
8. `src/repositories/membership-repository.ts` — `listMembersByOrganization()` loads member count.
9. `src/repositories/invite-repository.ts` — `countPendingInvitesByOrganization()` loads pending invite count for admins and owners only.
10. `src/repositories/audit-log-repository.ts` — `listAuditLogsByOrganization()` loads the feed.

Note: the dashboard does not hide audit rows from members. An `ORG_MEMBER` sees "Restricted" for the pending-invite count (`src/app/(app)/organizations/[slug]/page.tsx:61-64`) but still sees `invite.created` and `invite.accepted` rows in the feed, with the actor name and the invite ID (`:82-91`). The invitee email is in the row's `metadata`, which the page does not render. (by reading)

## Flow: Admin sends an invite from the members page
1. `src/app/(app)/organizations/[slug]/members/page.tsx` — the server resolves the organization through the user's membership (`:24-31`) and passes `organizationId` and `viewerRole` to the client panel (`:33-37`).
2. `src/components/organizations/member-access-panel.tsx` — `canManageInvites(viewerRole)` decides whether to render the form and the invite list (`:13-15`, `:25`, `:73`, `:131`).
3. `src/hooks/use-members.ts` — `useCreateInvite()` sends `POST /api/organizations/[organizationId]/invites` with `{ email, role }` (`:59-67`).
4. `src/app/api/organizations/[organizationId]/invites/route.ts` — `POST()` runs the guard with `ORG_ADMIN` (`:43-46`), then `createInviteSchema` (`:47`).
5. `src/services/invite-service.ts` — `createOrganizationInvite()` re-checks the role (`:48-50`), rejects an existing `PENDING` invite for that email (`:52-59`), and rejects an email that already belongs to a member (`:61-72`).
6. In a transaction: `createInvite()` with a 48-character hex token and a 7-day expiry (`:75-85`), and `createAuditLog()` with `invite.created` (`:87-100`).
7. Returns `201` with the full row.
8. Back in the hook, `onSuccess` invalidates both the invites and members queries (`use-members.ts:68-73`). The members list does not change on invite creation, so the second invalidation is a harmless extra fetch.

Nothing is sent to the invitee. There is no email integration, and no screen where the invitee could see the invite.

## Flow: Accept an invite by hand (the only way to exercise acceptance)
The shipped seed cannot do this directly, because the seeded invite's email has no user. This works with the seed as is:
1. Sign in as `admin@acme.test`. On the Acme members page, invite `owner@globex.test` as `ORG_MEMBER`.
2. Read the new invite's `id` and `organizationId` from the `POST` response in the browser's network panel.
3. Sign out and sign in as `owner@globex.test`.
4. From the browser console on the app's origin: `fetch("/api/organizations/<organizationId>/invites/<inviteId>/accept", { method: "POST" }).then(r => r.status)`.
5. Expected: 200. Reload `/`. The sidebar now lists Acme, with role `MEMBER`.
6. Repeat step 4. Expected: 409 "Only pending invites can be accepted." (`invite-service.ts:126-128`).

The same call made while signed in as anyone other than `owner@globex.test` returns 403 while the invite is pending, and 409 after it has been accepted (check C6, run).

## Flow: Two acceptances race (Finding 2)
1. Two `POST .../accept` requests from the same user arrive together.
2. Both run `findUserById()`, `findInviteByIdScoped()` and `findMembership()` (`invite-service.ts:111-145`). Both see a `PENDING` invite and no membership.
3. Both open a transaction (`:147`). The first `createMembership()` succeeds.
4. The second `createMembership()` violates `@@unique([organizationId, userId])` (`prisma/schema.prisma:88`). Prisma throws `P2002`.
5. `acceptOrganizationInvite()` has no `try/catch`. The route's `handleRouteError()` does not know `P2002` and returns 500 (`src/lib/http/api-response.ts:44-53`).
6. Final state: one membership, invite `ACCEPTED`, one `invite.accepted` audit row. The client that lost sees "Internal server error."

Reproduced in check C7 (run).

## Flow: Expired invite blocks the email (Finding 1)
1. An invite for `late@acme.test` was created more than 7 days ago and never accepted. Its row is still `PENDING`.
2. If that user calls accept: 409 "This invite has expired." (`invite-service.ts:130-132`). The row stays `PENDING`.
3. The admin tries to invite `late@acme.test` again. `findPendingInviteByEmail()` (`src/repositories/invite-repository.ts:53-64`) finds the expired row, because it filters only on `status`. Result: 409 "A pending invite already exists for that email."
4. There is no revoke route, so the admin has no way out.

Reproduced in check C9 (run).

## Flow: Cross-tenant project ID (IDOR attempt)
1. `admin@acme.test` sends `PATCH /api/organizations/<acmeId>/projects/<globexProjectId>` with `{ "status": "ARCHIVED" }`.
2. `requireOrganizationAccess()` passes, because the caller is an Acme admin and the URL names Acme.
3. `findProjectByIdScoped({ organizationId: acmeId, projectId: globexProjectId })` returns `null`, because the filter includes `organizationId` (`src/repositories/project-repository.ts:39-45`).
4. The service throws 404 "Project not found." (`src/services/project-service.ts:100-102`). Nothing is written.

Variant: `PATCH /api/organizations/<globexId>/projects/<globexProjectId>` as the Acme admin fails earlier, at the guard, with 404 "Organization not found." Reproduced in checks C3 and C4 (run).

## Flow: Archive and activate race (Finding 4)
1. Two admins look at the same `DRAFT` project. One clicks "Move to archived", the other "Move to active" (`src/components/projects/project-workspace.tsx:36-41`).
2. Both requests load the project as `DRAFT` (`project-service.ts:95-98`) and both pass `assertValidProjectStatusTransition()` (`:104`).
3. Both transactions run `updateMany()` with `where: { id, organizationId }` only (`project-repository.ts:70-79`). Whichever runs last decides the final status.
4. If the archive lands first, the project ends `ACTIVE`, which the transition rule is supposed to make impossible. Both audit rows say `from: DRAFT`.

Reproduced in check C10 (run).

## Flow: Platform admin uses the override
1. Sign in as `platform@starter.test`. The browser lands on the landing page, because the user has no memberships (`src/app/page.tsx:9-16`).
2. From the console: `fetch("/api/organizations/<globexId>/projects").then(r => r.json())`.
3. `requireOrganizationAccess()` finds no membership, sees `PLATFORM_ADMIN`, loads the organization, and returns `effectiveRole: ORG_OWNER` (`src/lib/middleware/require-organization-access.ts:38-51`).
4. The project list comes back, still filtered by the Globex ID.
5. Visiting `/organizations/globex` in the browser gives a 404 page, because the layout has no override path (`layout.tsx:50-57`).

## Flow: Malformed JSON (Finding 7)
1. Any route that reads a body, for example `POST /api/organizations/<acmeId>/projects` as an admin, with the body `{"name":`.
2. The guard passes. `parseJsonBody()` calls `request.json()` (`src/lib/http/parse-request.ts:13`), which throws `SyntaxError`.
3. `handleRouteError()` matches neither `HttpError` nor `ZodError`. It logs the error and returns 500.

Reproduced in check C12 (run).

