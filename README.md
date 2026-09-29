# TenantOS Starter

Production-style multi-tenant SaaS starter built with Next.js, TypeScript, Prisma, Tailwind, Zod, React Query, and REST APIs.

This repo is organized around explicit backend boundaries:

- `src/app/api/` holds the HTTP layer, for example [src/app/api/organizations/[organizationId]/projects/route.ts](src/app/api/organizations/[organizationId]/projects/route.ts).
- `src/lib/middleware/` holds auth and tenant access guards, for example [src/lib/middleware/require-organization-access.ts](src/lib/middleware/require-organization-access.ts).
- `src/services/` holds business rules, for example [src/services/project-service.ts](src/services/project-service.ts).
- `src/repositories/` holds Prisma queries, for example [src/repositories/project-repository.ts](src/repositories/project-repository.ts).
- `prisma/schema.prisma` defines the domain model and tenant-owned tables.

## Stack

The app uses the requested default stack except for one deliberate deviation:

- `Next.js`, `React`, `TypeScript`, `Node.js`
- `Prisma`
- `Tailwind`
- `Zod`
- `React Query`
- `REST APIs`
- `SQLite` instead of PostgreSQL for this starter

SQLite is used here so the project stays runnable in one workspace with no Docker or hosted database dependency. The architecture is still Postgres-ready because tenant scoping lives in `src/lib/middleware/require-organization-access.ts` and the repository layer, not in SQLite-specific behavior.

## Quick Start

```bash
pnpm install
pnpm db:reset
pnpm dev
```

## Demo Users

- `owner@acme.test` / `demo12345`
- `admin@acme.test` / `demo12345`
- `member@acme.test` / `demo12345`
- `owner@globex.test` / `demo12345`

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm test:run
pnpm build
```

## Docs

- `docs/architecture/README.md`
- `docs/architecture/domain-model.md`
- `docs/architecture/auth-and-permissions.md`
- `docs/architecture/request-lifecycle.md`
- `docs/learning/guided-reading-path.md`
- `docs/learning/load-bearing-files.md`
- `docs/learning/flow-traces.md`
- `docs/learning/concepts-demonstrated.md`
- `docs/learning/build-journal.md`
- `docs/learning/testing-rationale.md`

