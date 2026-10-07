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

**Correction:** `AuditLog.organizationId` is optional (`String?`, `prisma/schema.prisma:130`) and its relation uses `onDelete: SetNull` (`:137`). `createAuditLog()` also accepts `organizationId?: string | null` (`src/repositories/audit-log-repository.ts:11`). So audit rows are tenant-owned only while the organization exists. Every current call site passes an organization ID. **Precision:** two `Membership` reads are scoped by the signed-in `userId` rather than by `organizationId` (`src/repositories/organization-repository.ts:9-24` and `:35-50`). That is correct for "list my organizations", but it means the sentence above is true for every query keyed by an ID from the URL, not for literally every query.

## Field reference

Line numbers refer to `prisma/schema.prisma`.

### User (`:38-51`)

| Field | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | |
| `email` | `String @unique` | Exact, case-sensitive match in SQLite. Sign-in lowercases input first (`src/lib/validation/auth-schemas.ts:10`). |
| `name` | `String` | |
| `passwordHash` | `String` | bcrypt, 10 rounds (`src/lib/auth/password.ts:9-13`). Selected only by `findUserByEmail()` (`src/repositories/user-repository.ts:9-15`). |
| `platformRole` | `PlatformRole @default(USER)` | `USER` or `PLATFORM_ADMIN` (`:14-17`) |

### Session (`:53-64`)

| Field | Notes |
|---|---|
| `tokenHash @unique` | SHA-256 of the cookie value. The raw token is never stored. |
| `expiresAt` | Indexed (`:63`). Checked on every lookup (`src/repositories/session-repository.ts:26-28`). |
| `revokedAt?` | Set by sign-out. Never cleared. |
| `user` | `onDelete: Cascade` (`:60`). Deleting a user deletes their sessions. |

### Organization (`:66-76`)

`slug @unique` (`:69`) is what page URLs use (`/organizations/[slug]`). API URLs use `id`. The organization switcher comment explains the split (`src/components/organizations/organization-switcher.tsx:5`). There is no route that creates, renames or deletes an organization. Organizations exist only through the seed.

### Membership (`:78-90`)

| Field | Notes |
|---|---|
| `organizationId`, `userId` | `@@unique([organizationId, userId])` (`:88`). One membership per user per organization. This constraint is what stops a double membership when two acceptances race (check C7, run). |
| `role` | `MembershipRole`: `ORG_OWNER`, `ORG_ADMIN`, `ORG_MEMBER` (`:19-23`) |
| relations | both `onDelete: Cascade` (`:85-86`) |

There is no route that changes a role or removes a member. The only ways a membership is created are the seed and invite acceptance (`src/services/invite-service.ts:148-155`).

### Invite (`:92-111`)

| Field | Notes |
|---|---|
| `email` | Stored lowercased and trimmed because `createInviteSchema` transforms it (`src/lib/validation/invite-schemas.ts:11`). Compared to the user's email with `!==` at acceptance (`invite-service.ts:134`). |
| `role` | Limited to `ORG_ADMIN` or `ORG_MEMBER` by the schema (`invite-schemas.ts:12-15`). |
| `status` | `InviteStatus`, default `PENDING` (`:97`) |
| `token @unique` | 24 random bytes as hex (`invite-service.ts:29-31`). Never read by any lookup. |
| `expiresAt` | Set to now plus 7 days (`invite-service.ts:82`). |
| `invitedByUser` | `onDelete: Restrict` (`:106`). A user who has sent invites cannot be deleted. |
| `acceptedByUser` | `onDelete: SetNull` (`:107`) |
| indexes | `(organizationId, status)` and `(organizationId, email)` (`:109-110`). Neither is unique, so the database does not stop two pending invites for the same email (check C8, run). |

### Project (`:113-126`)

| Field | Notes |
|---|---|
| `code` | `@@unique([organizationId, code])` (`:124`). Codes are unique per organization, not globally. The same code in two organizations is fine (check C11, run). |
| `status` | `ProjectStatus`, default `DRAFT` (`:119`) |
| `description` | Required (`String`, not optional). The create schema requires 10 to 500 characters (`src/lib/validation/project-schemas.ts:21`). |

### AuditLog (`:128-142`)

| Field | Notes |
|---|---|
| `organizationId?` | Optional, `SetNull` on organization delete |
| `actorUser` | `onDelete: Restrict` (`:138`). Any user who has ever acted cannot be deleted. |
| `metadata?` | A JSON string. `createAuditLog()` calls `JSON.stringify()` (`audit-log-repository.ts:23`). SQLite has no JSON column type in this schema. |
| indexes | `(organizationId, createdAt)` and `(actorUserId, createdAt)` |

## State machines

### Invite status

```text
PENDING --(acceptOrganizationInvite)--> ACCEPTED
PENDING --(nothing)--> REVOKED      (no code path)
PENDING --(nothing)--> EXPIRED      (no code path)
```

Only one transition exists in code (`invite-service.ts:157-166`). An invite past its `expiresAt` stays `PENDING` in the table. The acceptance service rejects it by comparing dates (`:130-132`). The "already pending" check during creation does not compare dates, so an expired invite blocks a new one for the same email (check C9, run; see Finding 1 in `auth-and-permissions.md`).

### Project status

The server rule is `assertValidProjectStatusTransition()` (`src/lib/authorization/organization-policy.ts:48-56`). The check ran all nine pairs (check C2, run):

| From \ To | DRAFT | ACTIVE | ARCHIVED |
|---|---|---|---|
| DRAFT | allowed (no-op) | allowed | allowed |
| ACTIVE | allowed | allowed (no-op) | allowed |
| ARCHIVED | 409 | 409 | allowed (no-op) |

So `ARCHIVED` is terminal, and everything else is open. `ACTIVE -> DRAFT` is allowed by the server even though the UI never offers it: the UI shows `DRAFT -> ACTIVE/ARCHIVED` and `ACTIVE -> ARCHIVED` only (`src/components/projects/project-workspace.tsx:36-41`). No-op transitions still write an audit row (`src/services/project-service.ts:133-146`).

The rule is checked before the transaction opens, so it is not race-safe. See Finding 4 in `auth-and-permissions.md` (check C10, run).

## Delete behavior

No route deletes anything. These are what the schema would do if a delete were added:

| Delete | Effect |
|---|---|
| Organization | Memberships, invites and projects cascade (`:85`, `:105`, `:122`). Audit rows survive with `organizationId = null` (`:137`). |
| User with sessions or memberships only | Sessions and memberships cascade (`:60`, `:86`). |
| User who sent an invite or has audit rows | Blocked by `Restrict` (`:106`, `:138`). |

## Seed data

`prisma/seed.ts` creates this data. All passwords are `demo12345`.

| User | Platform role | Acme | Globex |
|---|---|---|---|
| `owner@acme.test` | USER | ORG_OWNER | ORG_MEMBER (`:139-152`) |
| `admin@acme.test` | USER | ORG_ADMIN | none |
| `member@acme.test` | USER | ORG_MEMBER | none |
| `owner@globex.test` | USER | none | ORG_OWNER |
| `platform@starter.test` | PLATFORM_ADMIN (`:62-67`) | none | none |

Projects: `ACME-OPS` (Acme, `ACTIVE`) and `GLOBEX-RISK` (Globex, `DRAFT`) (`:155-196`). One invite: `finance@acme.test` to Acme as `ORG_MEMBER`, token `acme-finance-invite` (`:198-216`). No user with that email exists, and there is no sign-up route, so the seeded invite cannot be accepted as shipped.

`owner@acme.test` is the most useful account for learning: it is an owner in one organization and a plain member in the other. Switching organizations in the sidebar changes what the same person can do.

The seed is mostly idempotent because it upserts by unique keys. The two `organization.seeded` audit rows are plain `create()` calls with `.catch(() => null)` (`:218-238`). They are added again on every run against an existing database. `pnpm db:reset` deletes the database first (`scripts/reset-db.ts:33-39`), so this only matters if `prisma/seed.ts` is run on its own.

## Honesty note

The schema has seven models and the services implement a small slice of what they could support. This document does not describe roles, revocation, organization management or member removal as features, because none of those have routes. The documentation set as a whole was expanded about threefold in the 2026-10 review, and stopped there on purpose: the app has eleven route handlers, five services and seven models, and further length would have meant repeating the same facts rather than adding grounded ones.

