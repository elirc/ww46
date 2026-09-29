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

`src/components/` and `src/hooks/`
These hold the client-side UI and API hooks. `src/components/projects/project-workspace.tsx` calls `src/hooks/use-projects.ts`, which talks only to tenant-scoped API routes.

`prisma/`
`prisma/schema.prisma` defines the relational model. `prisma/seed.ts` creates demo users, organizations, memberships, invites, projects, and audit entries.

`scripts/`
`scripts/reset-db.ts` rebuilds the local SQLite file from the Prisma schema and reseeds demo data. This exists because the starter is intentionally self-contained.

`tests/`
This is the purposeful verification layer. `tests/auth-permission.test.ts` covers protected endpoint rejection, and `tests/tenant-isolation.test.ts` guards the repository-level organization filter.

## Layering Rule

Requests should flow in one direction:

`src/app/api/.../route.ts` -> `src/lib/middleware/...` -> `src/lib/validation/...` -> `src/services/...` -> `src/repositories/...`

Pages follow a similar rule:

`src/app/(app)/.../page.tsx` -> `src/services/...` -> `src/repositories/...`

Client components never call Prisma or service code directly. Repository files never know about HTTP. Service files never know about React rendering.

