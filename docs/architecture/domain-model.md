# Domain Model

```mermaid
erDiagram
  User ||--o{ Session : owns
  User ||--o{ Membership : joins
  Organization ||--o{ Membership : contains
  Organization ||--o{ Invite : owns
  User ||--o{ Invite : invited_by
  User ||--o| Invite : accepted_by
  Organization ||--o{ Project : owns
  Organization ||--o{ AuditLog : records
  User ||--o{ AuditLog : acts
```

## User

Schema/model file: `prisma/schema.prisma` — `model User`

Primary service file: `src/services/auth-service.ts` — `signIn()`, `getCurrentSessionUser()`, and `requireCurrentSessionUser()` define how a user becomes an authenticated actor.

## Session

Schema/model file: `prisma/schema.prisma` — `model Session`

Primary service file: `src/services/auth-service.ts` — `signIn()` creates sessions through `src/repositories/session-repository.ts#createSession()`, and `signOut()` revokes them.

## Organization

Schema/model file: `prisma/schema.prisma` — `model Organization`

Primary service file: `src/services/organization-service.ts` — `listOrganizationsForAppShell()`, `getOrganizationBySlugForUser()`, and `getOrganizationDashboard()` build the org-level read models.

## Membership

Schema/model file: `prisma/schema.prisma` — `model Membership`

Primary service file: `src/services/membership-service.ts` — `listOrganizationMembers()` owns the member-directory read path after tenant access has been resolved.

## Invite

Schema/model file: `prisma/schema.prisma` — `model Invite`

Primary service file: `src/services/invite-service.ts` — `createOrganizationInvite()`, `listOrganizationInvites()`, and `acceptOrganizationInvite()` own invite lifecycle rules.

## Project

Schema/model file: `prisma/schema.prisma` — `model Project`

Primary service file: `src/services/project-service.ts` — `createOrganizationProject()`, `listOrganizationProjects()`, and `transitionOrganizationProjectStatus()` own project behavior.

## AuditLog

Schema/model file: `prisma/schema.prisma` — `model AuditLog`

Primary service file: no standalone audit service exists. Audit writes are appended from `src/services/project-service.ts` and `src/services/invite-service.ts` through `src/repositories/audit-log-repository.ts#createAuditLog()`.

## Ownership Boundaries

Tenant-owned entities are `Membership`, `Invite`, `Project`, and `AuditLog`. Each one carries `organizationId` directly in `prisma/schema.prisma`, and every Prisma query touching those tables is scoped by `organizationId` in the matching repository file.

