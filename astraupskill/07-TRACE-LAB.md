# Trace lab

| Scenario | Initial read | Update result | Later calls | Response |
|---|---|---|---|---|
| Admin success | scoped ACTIVE | count 1 | reread ARCHIVED, audit | project |
| Zero-row write | scoped ACTIVE | count 0 | none | 409 |
| Missing project | null | no update | none | 404 |
| Member caller | policy denial | no lookup | none | 403 |

The second row is the new correctness boundary. A stale old row is not returned as success because the count confirms a matched mutation, not a committed transaction. The first row demonstrates why a reread is still useful after count one: the service returns persisted state rather than reconstructing it from input. The fourth row demonstrates that permission failure precedes tenant data access in this service. Run [the lab](../tests/runtime-project-status-race.test.mjs) and compare its call arrays. The expanded tests assert the transaction client on update, post-update read and audit; the initial read intentionally has no transaction client. A provider trace should add SQL row counts and transaction rollback. The current table and test establish service behavior only.