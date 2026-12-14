# V-01 — Verification-only final P0 evidence

**Timebox target:** 0.5 hours; required checks remain required even if target exceeded.  
**No implementation PR.**

Read `AGENTS.md`, `docs/PRODUCT.md`, `TEST_STRATEGY.md`, `DEPLOYMENT.md`, current README and handoff. WO-05 must have been human-merged. This is verification only: do not edit tracked files, create branch, commit, push or open PR. Generated build/test outputs and isolated test services are allowed; no mutation of production or persistent human data. If a failure needs repair, report it and stop; strategic model issues a separate scoped repair work order.

1. Fetch/checkout current remote `main` in clean disposable environment; report SHA, working tree, open PRs, CI status and existing evidence. Verify all P0-01–13 against actual code/test artifacts, not report confidence. Check docs match behavior; note any scope deviations or unsupported claims.
2. Run clean installs from committed locks, frontend lint/typecheck/unit/build/e2e, backend Ruff/pytest, `git diff --check`. Record exact commands, pass/fail/skip/not-run/blocked counts and CI evidence for this SHA. Use synthetic data only. Review negative coverage and key invariants (coordinates, hierarchy/order, revision/dirty state, immutability, no auth exposure).
3. Run Compose config and fresh stack smoke, real backend stop/recreate verification per `DEPLOYMENT.md` on current main (or cite actual matching-SHA evidence for a check and explain why it remains valid; required missing/changed evidence must be rerun). No production data. Record loopback bindings, backend internal, same web ID, changed backend ID, health, preserved original image and saved/retried document, failure/dirty UI. Do not restart web to hide DNS failure. Verify no data loss in claimed scope. Report any failed/skipped check. Do not use destructive volume cleanup.
4. Check tracked files and recent diff for secrets, DBs, real images, unintended artifacts, dependency lock/pins, relevant security scan findings, and no docs overclaims. Do not claim production certification. Report exact known limitations: no authentication, single operator, no public deployment, no durable browser-close recovery, API outage during restart, normal still JPEG/PNG only, limited shapes/hierarchy operations.

Return the following evidence report to the strategic model:

```text
Tested main SHA / clean tree / CI links:
Acceptance matrix P0-01 through P0-13: PASS | FAIL | SKIP | NOT_RUN | BLOCKED, with exact evidence pointers per ID:
Commands and counts/status:
Browser and Compose evidence (image/document comparison, container IDs, health, screenshots or precise observations):
Dependency/safety/doc checks:
Known limitations and blockers:
RESULT: OK | FAIL | ENVIRONMENT_BLOCKED
Recommended next: controlled prototype demonstration | scoped repair | incomplete
```

Only the strategic model recommends release and the human approves it. No successful prototype claim if a required acceptance gate is failed, skipped or unverified. If time expires, return partial evidence and precise missing checks instead of claiming success.
