# Testing Rationale

## `tests/auth-permission.test.ts` — `POST /api/organizations/[organizationId]/projects` returns `403`
This test matters because protected write endpoints are where role drift becomes an incident. The route is the place where a forged client request lands, so the test checks the observable contract the API gives back when access is denied.

Production bug this catches:
An org member accidentally gaining admin write power after a route refactor or guard wiring mistake.

**Correction (what the test can actually catch):** the test mocks `requireOrganizationAccess()` to reject with 403 no matter what arguments it receives (`tests/auth-permission.test.ts:4-8`, `:22-24`). So it does not check which `minimumRole` the route asks for. If someone changed `MembershipRole.ORG_ADMIN` to `MembershipRole.ORG_MEMBER` at `src/app/api/organizations/[organizationId]/projects/route.ts:45`, this test would still pass. What it does catch is a route that stops calling the guard at all: then the real `parseJsonBody()` and schema run, the mocked `createOrganizationProject()` returns `undefined`, the route returns 201, and the assertion fails. It also proves that `handleRouteError()` passes an `HttpError` status through. Adding `expect(requireOrganizationAccessMock).toHaveBeenCalledWith({ organizationId: "org_1", minimumRole: "ORG_ADMIN" })` would close the gap. (by reading)

What a fuller production suite would add:
An integration test that signs in real seeded users, calls the route with a live session cookie, and verifies both `ORG_MEMBER` rejection and `ORG_ADMIN` success.

## `tests/validation-boundary.test.ts` — `createProjectSchema` rejects malformed `code`
This test matters because validation bugs look harmless during development but create bad rows that haunt every later feature. Project codes are especially important because uniqueness and filtering depend on consistent normalization.

Production bug this catches:
Mixed-case or space-containing project codes slipping into the database and breaking dedupe, search, or reporting logic.

What a fuller production suite would add:
Table-driven tests covering maximum lengths, short descriptions, trimming, and collisions after uppercase normalization.

## `tests/project-status-transition.test.ts` — archived project cannot return to active
This test matters because state transitions are where CRUD apps stop being "simple forms" and start needing domain rules. The test calls the service layer, which is exactly where the real rule should live.

Production bug this catches:
An archived record being silently reactivated and re-entering workflows that assume archive is terminal.

What a fuller production suite would add:
A matrix test of every valid and invalid project transition plus an audit-log assertion after valid transitions.

## `tests/tenant-isolation.test.ts` — `findProjectByIdScoped()` includes `organizationId`
This test matters because one missing tenant filter is enough to leak another customer's data. Repository tests are a good place to pin that query shape down.

Production bug this catches:
A developer refactors the repository to `findUnique({ where: { id } })` and unintentionally turns globally guessable IDs into a cross-tenant read path.

What a fuller production suite would add:
Live database tests that seed multiple organizations and assert an org A request cannot read or mutate org B rows through every repository method.

## Does `pnpm test` run these tests?

Yes, with two conditions.

- `vitest.config.ts` sets no `include`, so Vitest uses its default pattern, which matches `tests/*.test.ts`. The `@` alias points at `src` (`vitest.config.ts:12-16`), which matches `tsconfig.json:21-23`.
- `pnpm test` is `vitest` (`package.json:11`). In an interactive terminal that starts watch mode and does not exit. `pnpm test:run` (`:12`) runs once. CI should use `test:run`.
- Every test file imports `@prisma/client`, directly (`tests/project-status-transition.test.ts:2`) or through `src/lib/validation/project-schemas.ts:7` and `src/repositories/project-repository.ts:7`. The generated client must exist. `pnpm db:reset` generates it (`scripts/reset-db.ts:41`).
- `tests/tenant-isolation.test.ts` imports the real `src/lib/db.ts`, which constructs a `PrismaClient` at import time (`src/lib/db.ts:24`). The test never queries through it, because it passes a fake client to the repository function. No database file is needed.

The tests could not be executed for this review, because `node_modules` is not installed and installing is out of scope. The analysis above is by reading.

## What each test proves and does not prove

| Test | Proves | Does not prove |
|---|---|---|
| `auth-permission` | the project `POST` route calls the guard and turns a 403 `HttpError` into a 403 response | which role the route requires; that the real guard rejects members; any other route |
| `validation-boundary` | `createProjectSchema` rejects a code containing a space | lowercase normalization (`project-schemas.ts:17`), length limits, the name and description rules, the invite and sign-in schemas |
| `project-status-transition` | the service refuses `ARCHIVED -> ACTIVE` with 409 | `ARCHIVED -> DRAFT`; that allowed transitions write the update and the audit row; behavior under concurrency |
| `tenant-isolation` | `findProjectByIdScoped()` sends `{ id, organizationId }` to Prisma | the same for `findInviteByIdScoped()` and `updateInviteStatus()` (`updateProjectStatus()` is pinned by the runtime lab below); that services pass the URL's `organizationId` rather than some other value |
| `runtime-project-status-race` (`.mjs`, `node:test`) | seven service cases loaded from real source through `tests/helpers/load-typescript.mjs`: a successful transition re-reads and audits once inside `tx`; `count: 0` throws 409 before re-read or audit; a missing project gives 404 with no update; `ORG_MEMBER` gets 403 before any repository call; a missing re-read gives 500 with no audit; an update error propagates unchanged; `updateProjectStatus()` sends `where: { id, organizationId }` with no status | real Prisma SQL, concurrent transactions, rollback, and routes. Its last case pins the absence of a status predicate, so it documents Finding 4 rather than guarding against it |

Nothing in the suite touches invite creation or acceptance, which is the most stateful workflow in the app.

The runtime lab runs with `node --experimental-vm-modules --test tests/runtime-project-status-race.test.mjs` (see `astraupskill/VERIFICATION.md`; its committed record, `astraupskill/evidence/results.json`, shows 7 tests and exit code 0). Vitest's default include pattern also matches `.test.mjs`, so `pnpm test:run` would collect this `node:test` file too.

## Checks that were run

Because the repo's own tests could not run without installing dependencies, the review ran the real source files in a scratch copy with plain Node:

- Command: `node --experimental-strip-types --import ./fakes/register.mjs --test checks/ww46.test.ts` on Node 22.16.
- A resolve hook mapped `@/...` to a copy of `src/` (taken with `git archive HEAD src`). Only five modules were replaced: `@prisma/client` (enum objects and a `PrismaClientKnownRequestError` class), `@/lib/db` (an in-memory store), `@/lib/middleware/require-session` (returns a test-chosen user), `next/server` (`NextResponse.json` returns `{ status, body }`), and `zod` (a `ZodError` class only, because zod is not installed).
- The in-memory store enforces the schema's unique constraints (`Membership (organizationId, userId)`, `Project (organizationId, code)`, `Invite.token`, `User.email`, `Organization.slug`) by throwing `P2002`. Each call yields once, so concurrent calls interleave the way awaited database calls do. Its `$transaction` does not isolate or roll back. That does not change the race results, because every check that races runs before the transaction opens.
- Everything else ran unmodified: `organization-policy.ts`, `require-organization-access.ts`, all repositories used, `invite-service.ts`, `project-service.ts`, `api-response.ts`, `parse-request.ts`, `http-error.ts`.

Result: 14 of 14 checks passed.

| Check | What it shows | Result |
|---|---|---|
| C1 | role ladder: member < admin < owner | as documented |
| C2 | all 9 status pairs: only `ARCHIVED -> DRAFT` and `ARCHIVED -> ACTIVE` are refused (409) | as documented; `ACTIVE -> DRAFT` is allowed |
| C3 | guard: non-member 404, member below role 403, platform admin gets `ORG_OWNER` with `isPlatformOverride: true`, unknown org 404, signed out 401 | as documented |
| C4 | Acme admin + Acme org ID + Globex project ID -> 404, project unchanged | isolation holds |
| C5 | accept with Acme org ID + Globex invite ID -> 404, no membership | isolation holds |
| C6 | wrong user -> 403; stored mixed-case email -> 403; same wrong user after acceptance -> 409 | exact email match; state leak (Finding 6) |
| C7 | same user accepts twice concurrently -> one 200, one 500; exactly one membership | Finding 2 |
| C8 | two concurrent invites for one email -> two `PENDING` rows; a third, sequential one -> 409 | Finding 3 |
| C9 | expired invite: accept -> 409, row stays `PENDING`, re-invite -> 409 | Finding 1 |
| C10 | concurrent `ARCHIVED` and `ACTIVE` on a `DRAFT` project -> ends `ACTIVE`, both audit rows say `from: DRAFT`; sequentially, reactivation -> 409 | Finding 4. This check ran on source from before the `count !== 1` guard. By reading, the guard does not change the result, because both writes still match one row |
| C11 | duplicate project code -> 409; the same code in another org succeeds | `P2002` mapped here |
| C12 | malformed JSON -> `SyntaxError` -> 500; `ZodError` -> 400; `HttpError(409)` -> 409 | Finding 7 |
| C13 | invite list rows include the 48-character token | Finding 5 |
| C14 | an admin can invite another admin | as documented |

Finding numbers refer to `docs/architecture/auth-and-permissions.md`.

Limits of these checks: they do not exercise Next.js, real zod parsing, real cookies, or SQLite. The race checks show that the code has no guard against the interleaving. They do not measure how often it happens on a real server.

## Tests worth adding, tied to findings

Each sketch fits the existing Vitest style (mock repositories, call the service).

1. **Guard argument pinning (closes the auth-permission gap).** For each tenant route, assert the exact `minimumRole` passed to `requireOrganizationAccess()`. A table-driven test over the route table in `auth-and-permissions.md` keeps this short.
2. **Expired invite does not block re-invite (Finding 1).** Mock `findPendingInviteByEmail()` to behave like the fixed query, or better, test the repository's `where` shape the way `tenant-isolation.test.ts` does and assert it contains `expiresAt: { gt: expect.any(Date) }`. Today it would fail.
3. **Concurrent accept returns 409, not 500 (Finding 2).** Make the mocked `createMembership()` reject with `new Prisma.PrismaClientKnownRequestError(..., { code: "P2002", ... })` and assert the service throws `HttpError` 409. Today it would fail.
4. **Conditional status update (Finding 4).** Assert `updateProjectStatus()` is called with the old status in its filter. Today it would fail. The other half, `count === 0` producing 409, already passes: the runtime lab's second case covers it (`project-service.ts:116-118`). The lab's last case asserts the old filter shape, so it must change together with the fix.
5. **Acceptance order (Finding 6).** A non-invitee on an accepted invite should get 404 (or 403), not 409.
6. **Malformed JSON (Finding 7).** Call the project `POST` route with body `"{"` and assert 400. Today it returns 500.
7. **Invite email normalization.** `createInviteSchema.parse({ email: "  New@Acme.TEST ", role: "ORG_MEMBER" })` should give `new@acme.test`.
8. **Scoped invite update.** Pin `updateInviteStatus()`'s `where` to include `organizationId`, the same way the project test does.

Tests 2 to 6 are written to fail first. Each one proves its finding and then guards the fix.

### Sketch: test 3 in the existing style

This follows `tests/project-status-transition.test.ts`: mock the repositories and `@/lib/db`, then call the service. It is a sketch and has not been run, because the repo's dependencies are not installed.

```ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InviteStatus, MembershipRole, Prisma } from "@prisma/client";

const createMembershipMock = vi.fn();

vi.mock("@/repositories/user-repository", () => ({
  findUserById: vi.fn().mockResolvedValue({ id: "u1", email: "pat@example.com" }),
  findUserByEmail: vi.fn(),
}));
vi.mock("@/repositories/invite-repository", () => ({
  findInviteByIdScoped: vi.fn().mockResolvedValue({
    id: "inv1",
    organizationId: "org_1",
    email: "pat@example.com",
    role: MembershipRole.ORG_MEMBER,
    status: InviteStatus.PENDING,
    expiresAt: new Date(Date.now() + 60_000),
  }),
  updateInviteStatus: vi.fn(),
  createInvite: vi.fn(),
  findPendingInviteByEmail: vi.fn(),
  listInvitesByOrganization: vi.fn(),
}));
vi.mock("@/repositories/membership-repository", () => ({
  findMembership: vi.fn().mockResolvedValue(null),
  createMembership: createMembershipMock,
}));
vi.mock("@/repositories/audit-log-repository", () => ({ createAuditLog: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: { $transaction: vi.fn(async (cb: (tx: unknown) => unknown) => cb({})) },
}));

describe("acceptOrganizationInvite under a concurrent duplicate", () => {
  beforeEach(() => vi.clearAllMocks());

  it("turns a membership unique violation into 409", async () => {
    createMembershipMock.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    const { acceptOrganizationInvite } = await import("@/services/invite-service");
    await expect(
      acceptOrganizationInvite({ organizationId: "org_1", inviteId: "inv1", actorUserId: "u1" }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
```

Today this test fails, because the `P2002` error escapes unchanged. After the fix in Finding 2, it passes.

### Sketch: test 2 as a query-shape test

This follows `tests/tenant-isolation.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { findPendingInviteByEmail } from "@/repositories/invite-repository";

describe("findPendingInviteByEmail", () => {
  it("ignores invites that have already expired", async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const fakeDb = { invite: { findFirst } } as unknown as Parameters<typeof findPendingInviteByEmail>[1];

    await findPendingInviteByEmail({ organizationId: "org_1", email: "pat@example.com" }, fakeDb);

    expect(findFirst).toHaveBeenCalledWith({
      where: expect.objectContaining({
        organizationId: "org_1",
        email: "pat@example.com",
        status: "PENDING",
        expiresAt: { gt: expect.any(Date) },
      }),
    });
  });
});
```

Today this fails, because the `where` has no `expiresAt` (`src/repositories/invite-repository.ts:57-63`).

## Manual checks worth doing once

These need the app running (`pnpm db:reset`, then `pnpm dev`). They were not run for this review.

| Do | Expect | Why |
|---|---|---|
| Sign in as `member@acme.test`, open Projects | no create form, no status buttons | client hint matches the server rule |
| In the console, `POST` a project as that member | 403 | the server enforces it anyway |
| Sign in as `owner@acme.test`, switch to Globex | role shows `MEMBER`, controls disappear | same user, different tenant role |
| Sign in as `admin@acme.test`, invite `owner@globex.test`, then try again | 201, then 409 | duplicate pending check |
| Run `pnpm db:reset` while signed in, then reload a page | look for a cookies error rather than a redirect | the stale-cookie scenario in `auth-and-permissions.md` |

