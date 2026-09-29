# Graduated practice

**Level 1:** An ORG_ADMIN reads ACTIVE and requests ARCHIVED; `updateMany` returns count one. Predict the repository calls, returned status, and audit action.

**Level 2:** The same request receives count zero. Predict whether the service rereads, audits, or returns the old project. State the response status and why.

**Level 3:** The initial scoped lookup returns null. Predict the error and list the writes that must be absent. Explain the role of organizationId in that lookup.

**Level 4:** An ORG_MEMBER supplies the same project and next status. Predict whether policy, repository, or transaction code runs. Distinguish authorization from tenant isolation.

**Level 5:** Design a provider-backed race test where a project disappears after the initial read. Decide whether HTTP 409 is stable for clients and what audit guarantees should hold. Add a case for a zero-row update followed by a stale row still visible. Write predictions before examining the solutions, then compare traces rather than only final values.