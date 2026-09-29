# Verification and limits

Executed from the staged `ww46` project:

```text
node --experimental-vm-modules --test tests/runtime-project-status-race.test.mjs
```

Seven cases passed: successful admin transition with reread and one audit, zero-row update conflict before stale reread or audit, missing scoped project with no update, and member denial before repository access. The actual project service and organization policy were loaded through the VM helper. Results are in [evidence/results.json](evidence/results.json) and the TAP log is [evidence/crud-b07-astra-runtime.log](evidence/crud-b07-astra-runtime.log).

The test does not execute Next routes, Prisma SQL, concurrent database transactions, or rollback after audit failure. The production fix specifically handles the `updateMany` count contract. It does not add retries or change status policy. Before release, run normal typecheck and provider-backed race tests. The evidence supports the stated service-level cases and tenant-scoped call ordering only.
The handoff records the exact command and result count so a reviewer can distinguish this executed service check from unrun integration assumptions.
 This distinction keeps review focused on evidence rather than assumptions.

Three additional cases cover a missing post-update reread (500 without audit), preserved update error identity, and the actual repository updateMany arguments. Real HttpError and organization policy execute, with generated enum exports adapted. The where predicate contains id and organizationId only. A competing status change does not necessarily yield count zero, so this fix is not optimistic concurrency control and cannot prevent every stale transition.

## Astra execution evidence

The captured focused production-source suite executed 7 tests: all passed, zero failed and zero skipped. Read the [captured output](evidence/crud-b07-astra-runtime.log) and [exact command and limits](evidence/results.json). Earlier check records remain preserved in the workspace.
