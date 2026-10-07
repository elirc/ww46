# Graduated practice

Write each prediction before you open the solutions. Check it against `src/services/project-service.ts:84-149` and the call arrays in `tests/runtime-project-status-race.test.mjs`.

**Level 1.** **Goal:** An ORG_ADMIN reads ACTIVE and requests ARCHIVED, and `updateMany` returns count one. Predict the repository calls, the returned status, and the audit action. **Check:** the first runtime case asserts the calls `['find', 'update', 'find', 'audit']` and `result.status === 'ARCHIVED'`. The audit action is `project.status_changed` (line 137).

**Level 2.** **Goal:** The same request receives count zero. Predict whether the service rereads, audits, or returns the old project, and state the response status. **Check:** the second case expects 409 with the calls `['find', 'update']` only. The throw is at line 117.

**Level 3.** **Goal:** The initial scoped lookup returns null. Predict the error and list the writes that must be absent, then explain the role of `organizationId` in that lookup. **Check:** the third case expects 404 (lines 100-102) with only `['find']`. Because the lookup filters on `organizationId`, another tenant's project is reported as missing.

**Level 4.** **Goal:** An ORG_MEMBER supplies the same project and next status. Predict whether policy, repository, or transaction code runs, and separate authorization from tenant isolation. **Check:** the fourth case expects 403 and an empty call list. `canManageProjects` fails at lines 91-93 before any lookup.

**Level 5.** **Goal:** Design a provider-backed race test where a project disappears after the initial read. Decide whether HTTP 409 is stable for clients and what audit guarantees should hold. Add a second case: two concurrent status changes on the same row. **Check:** your design must explain why the second case still sees `count === 1` on both writes. The predicate is `{ id, organizationId }` only (`src/repositories/project-repository.ts:70-79`, pinned by the seventh runtime case). Closing that race needs an expected-status or version predicate, not just the count check.
