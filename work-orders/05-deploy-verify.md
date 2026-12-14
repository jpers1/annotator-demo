# WO-05 — Independent deployment and real outage verification

**Timebox target:** 1.25 hours.  
**PR branch suggestion:** `feature/05-deploy-verify`.

## Governing instructions and current state

Read `AGENTS.md`, `docs/DEPLOYMENT.md`, `TEST_STRATEGY.md`, `PRODUCT.md`, API and architecture. WO-04 must be human-merged. Verify current remote main SHA and all prior required tests/CI. Work only in approved disposable VM with test-specific volumes/project. No production deployment. Never remove persistent data as a shortcut.

## Goal and scope

Implement the minimal independent deployment and prove it. Use Docker Compose and pinned Nginx/Node/Python base images, locked dependencies. Nginx static SPA and API proxy, backend internal, persistent SQLite volume; default host loopback only. No `depends_on` health gating static frontend. Resolve backend dynamically after recreate; test actual proxy configuration. Enforce upload cap, no API SPA fallback, appropriate cache/error behavior, non-root where practical, no secrets/data in build context. Health check real DB readiness. Document exact reproducible clean launch, backend-only update and test smoke in README/DEPLOYMENT (target commands should match implementation).

Perform the real outage/recreation procedure in `docs/DEPLOYMENT.md` using one open Chromium tab with a synthetic image. Establish saved revision, stop backend, verify static frontend 200 and API fails, draw another region in same tab, export, observe failed Save and retained dirty work, force-recreate backend without recreating web, confirm IDs/health, retry save, reload/reopen and compare all stored geometry and image hash. Verify original first edit survives. Record exact commands, container IDs, result, relevant screenshots/document hashes/JSON comparison and timings; do not mock service outage. Automate smoke where simple; reproducible manual browser steps plus concrete evidence acceptable for actual outage. Ensure CI still runs actual integrated tests. Test fresh Compose startup, no unintended public binding or backend port. Add deployment smoke script if useful and small; no speculative deployment framework.

## Acceptance criteria

P0-11 real outage and P0-13 plus all prior P0 gates preserved. Web remains available and same container while backend stopped/recreated; image remains and local editing works; saved data survives recreation and later edits save correctly. Actual Nginx DNS behavior verified, not assumed. No direct backend host port; no unauthorized access; no data deletion. README states prototype status, exact limitations, no auth, no public exposure, no durable offline recovery, no zero-downtime API claim.

## Non-goals

No production deployment, public HTTPS/access configuration, auth, high availability/load balancer, automatic backup scheduler, destructive volume operations, actual production restore drill, schema migration, new UI features, P1. Repair discovered release blockers only if minimal and within this WO; for broader issues stop and propose narrow repair. Do not mask failures by restarting web or deleting DB.

## Verification

Run full frontend lint/typecheck/unit/build/e2e, backend Ruff/pytest, `git diff --check`. Execute `docker compose config` and clean `up -d --build` in disposable project; record status/health and real outage evidence. Verify port bindings, dependency/secret hygiene and docs. Report actual tests not run/blocked. If Docker unavailable in VM, install/configure within authorized boundary or report real blocker; no claim of operational proof without it. Update docs and handoff with verified evidence and missing checks, not readiness claims beyond scope.

## Deliverable

One PR, no merge. Report full evidence and safety confirmations. After human approval/merge, V-01 verification-only at final SHA. If not enough time, explicitly classify incomplete prototype; no release waiver.
