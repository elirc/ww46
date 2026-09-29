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

## Flow: Archived project reactivation is rejected
1. `src/app/api/organizations/[organizationId]/projects/[projectId]/route.ts` — `PATCH()` validates `status`.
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

