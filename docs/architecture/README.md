# Architecture Overview

TenantOS Starter is a multi-tenant SaaS baseline with organizations, memberships, invites, project CRUD, audit logs, and explicit tenant-aware authorization.

The stack is `Next.js + React + TypeScript + Prisma + Tailwind + Zod + React Query + REST`. The only intentional deviation from the preferred defaults is SQLite instead of PostgreSQL. That choice keeps the starter runnable with `pnpm db:reset` while preserving production-style backend structure in `src/services/`, `src/repositories/`, and `src/lib/middleware/`.

## Folder Map

`src/app/`
This is the framework layer. Server-rendered pages such as `src/app/(app)/organizations/[slug]/page.tsx` call read-model services, and API routes such as `src/app/api/organizations/[organizationId]/projects/route.ts` terminate HTTP requests.

`src/lib/`
This holds cross-cutting infrastructure. `src/lib/auth/session.ts` owns cookie and token behavior, `src/lib/http/parse-request.ts` owns request validation entry, and `src/lib/middleware/require-organization-access.ts` owns tenant access resolution.

`src/services/`
This is the business layer. `src/services/project-service.ts` owns project creation and status transitions, `src/services/invite-service.ts` owns invite lifecycle rules, and `src/services/auth-service.ts` owns session orchestration.

`src/repositories/`
This is the database boundary. `src/repositories/project-repository.ts`, `src/repositories/invite-repository.ts`, and `src/repositories/membership-repository.ts` contain the Prisma queries, with inline comments marking every tenant filter.

**Precision:** most tenant filters have a "Tenant boundary" comment, but not all. `countPendingInvitesByOrganization()` (`src/repositories/invite-repository.ts:41-51`) and `findPendingInviteByEmail()` (`:53-64`) filter by `organizationId` without the comment. The filters are present. Only the comment is missing.

`src/components/` and `src/hooks/`
These hold the client-side UI and API hooks. `src/components/projects/project-workspace.tsx` calls `src/hooks/use-projects.ts`, which talks only to tenant-scoped API routes.

`prisma/`
`prisma/schema.prisma` defines the relational model. `prisma/seed.ts` creates demo users, organizations, memberships, invites, projects, and audit entries.

`scripts/`
`scripts/reset-db.ts` rebuilds the local SQLite file from the Prisma schema and reseeds demo data. This exists because the starter is intentionally self-contained.

`tests/`
This is the purposeful verification layer. `tests/auth-permission.test.ts` covers protected endpoint rejection, and `tests/tenant-isolation.test.ts` guards the repository-level organization filter.

**Correction (completeness):** there are four test files, not two. `tests/validation-boundary.test.ts` checks one bad project code, and `tests/project-status-transition.test.ts` checks that `ARCHIVED -> ACTIVE` is refused. Each file has exactly one test. None of them touch a database. See `docs/learning/testing-rationale.md` for what each one proves and does not prove.

## Layering Rule

Requests should flow in one direction:

`src/app/api/.../route.ts` -> `src/lib/middleware/...` -> `src/lib/validation/...` -> `src/services/...` -> `src/repositories/...`

Pages follow a similar rule:

`src/app/(app)/.../page.tsx` -> `src/services/...` -> `src/repositories/...`

Client components never call Prisma or service code directly. Repository files never know about HTTP. Service files never know about React rendering.

**Precision:** services do know about HTTP status codes. They throw `HttpError` with a status (for example `src/services/invite-service.ts:49`, `:58`, `:123`), and `src/lib/authorization/organization-policy.ts:28` and `:54` throw 403 and 409. That is a deliberate shortcut in this starter: there is no separate domain-error type, so `handleRouteError()` can map errors without a translation table. The accept route also skips the validation step, because it has no body.

## API surface

Every route handler in the repo:

| Method and path | Handler file | Success | Called by the UI? |
|---|---|---|---|
| `POST /api/auth/sign-in` | `src/app/api/auth/sign-in/route.ts` | 201 `{ data: SessionUser }` | yes, `src/components/auth/sign-in-form.tsx:29-32` |
| `POST /api/auth/sign-out` | `src/app/api/auth/sign-out/route.ts` | 200 `{ data: { success: true } }` | no (the layout uses a server action) |
| `GET /api/me` | `src/app/api/me/route.ts` | 200 `{ data: SessionUser or null }` | no |
| `GET /api/organizations` | `src/app/api/organizations/route.ts` | 200 list of memberships | no (pages call the service directly) |
| `GET /api/organizations/:organizationId/members` | `.../members/route.ts` | 200 | yes, `src/hooks/use-members.ts:42-48` |
| `GET /api/organizations/:organizationId/invites` | `.../invites/route.ts` | 200 | yes, admins only (`use-members.ts:50-57`) |
| `POST /api/organizations/:organizationId/invites` | `.../invites/route.ts` | 201 | yes, `use-members.ts:59-74` |
| `POST /api/organizations/:organizationId/invites/:inviteId/accept` | `.../invites/[inviteId]/accept/route.ts` | 200 `{ data: membership }` | **no** |
| `GET /api/organizations/:organizationId/projects` | `.../projects/route.ts` | 200 | yes, `src/hooks/use-projects.ts:26-32` |
| `POST /api/organizations/:organizationId/projects` | `.../projects/route.ts` | 201 | yes, `use-projects.ts:34-49` |
| `PATCH /api/organizations/:organizationId/projects/:projectId` | `.../projects/[projectId]/route.ts` | 200 | yes, `use-projects.ts:51-69` |

Pages:

| URL | File | Data source |
|---|---|---|
| `/` | `src/app/page.tsx` | redirects a signed-in user to their first organization by name, otherwise shows the landing page |
| `/sign-in` | `src/app/sign-in/page.tsx` | same redirect, otherwise the form |
| `/organizations/[slug]` | `src/app/(app)/organizations/[slug]/page.tsx` | `getOrganizationDashboard()` |
| `/organizations/[slug]/projects` | `.../projects/page.tsx` | server resolves the org, client fetches projects |
| `/organizations/[slug]/members` | `.../members/page.tsx` | server resolves the org, client fetches members and invites |

The layout at `src/app/(app)/organizations/[slug]/layout.tsx` runs for all three organization pages.

## What the product does not have yet

These are absent from the code. Listing them prevents readers from looking for them:

- A way for an invitee to accept from the UI. The API route exists, but no page or component calls it, and the invitee has no screen that shows their pending invites.
- Sign-up. Users come only from `prisma/seed.ts`.
- Invite revoke or resend, member removal, role changes, organization create or delete.
- Next.js middleware or `proxy.ts`. Each page and route performs its own session check.
- Pagination. Member, invite and project lists return every row. The dashboard audit feed is capped at 8 (`src/repositories/audit-log-repository.ts:49`).

## Error contract

Every route wraps its body in `try { ... } catch (error) { return handleRouteError(error); }`. `handleRouteError()` (`src/lib/http/api-response.ts:19-54`) maps:

| Thrown | Response |
|---|---|
| `HttpError` | its own status, `{ error: { message, details } }` |
| `ZodError` | 400, `{ error: { message: "Invalid request payload.", details: error.flatten() } }` |
| anything else | 500, `{ error: { message: "Internal server error." } }`, and `console.error(error)` |

"Anything else" includes a `SyntaxError` from a malformed JSON body and a Prisma `P2002` that a service did not catch. `createOrganizationProject()` catches `P2002` and returns 409 (`src/services/project-service.ts:72-81`). `acceptOrganizationInvite()` does not. Both behaviors were reproduced (checks C7, C11, C12, run).

The client side of the contract is `fetcher()` (`src/lib/fetcher.ts:7-26`). It parses JSON before it checks `response.ok` (`:19-21`). If a server error page is HTML rather than JSON, the user sees a JSON parse error message instead of "Request failed." (by reading)

## The client layer

The browser side is small. It has four `"use client"` components (including the providers wrapper) and two hook files.

| File | Role | Notes |
|---|---|---|
| `src/components/providers/app-providers.tsx` | creates one `QueryClient` per browser session | held in `useState` so it survives re-renders (`:14-23`); `staleTime` 15 seconds (`:19`); devtools always mounted (`:28`) |
| `src/lib/fetcher.ts` | the only `fetch` wrapper | always sends `Content-Type: application/json` (`:13-16`); returns `payload.data`; throws `Error(payload.error.message)` on non-2xx (`:21-23`) |
| `src/hooks/use-projects.ts` | list, create, change status | all three share the key `["organizations", organizationId, "projects"]` (`:24`) and invalidate it after a mutation |
| `src/hooks/use-members.ts` | list members, list invites, create invite | `useInvites()` takes an `enabled` flag so members never request the admin-only invite list (`:50-57`) |
| `src/components/projects/project-workspace.tsx` | project form, list, status buttons | the buttons only offer `DRAFT -> ACTIVE/ARCHIVED` and `ACTIVE -> ARCHIVED` (`:36-41`) |
| `src/components/organizations/member-access-panel.tsx` | member list, invite form, invite list | shows each invite's status (`:160`), but has no revoke or resend control |
| `src/components/auth/sign-in-form.tsx` | sign-in form | pre-filled with `owner@acme.test` / `demo12345` (`:15-16`) |

`src/components/organizations/organization-switcher.tsx` has no `"use client"` directive. It is rendered on the server by the layout.

The client never decides access. If a hidden control were shown by mistake, the request would still meet the same guard as a forged request. The client copies of the role checks exist only so the UI does not offer actions that would fail.

Mutation errors are shown inline from the mutation's `error.message` (for example `project-workspace.tsx:141-145`). Because `fetcher()` passes the server's message through, the user sees the exact server text, such as "That project code already exists inside this organization."

## Where to go next

- Permissions, the route gate table, and numbered findings: `docs/architecture/auth-and-permissions.md`.
- Field-level schema notes and state machines: `docs/architecture/domain-model.md`.
- Step-by-step request walkthroughs with status codes: `docs/architecture/request-lifecycle.md`.
- Tests, what they prove, and the checks that were run: `docs/learning/testing-rationale.md`.

