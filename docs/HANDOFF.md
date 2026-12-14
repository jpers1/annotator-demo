# Strategic handoff — initial baseline

**State at preparation:** governance package prepared from human's product description, decision to target a basic functional prototype within one OAP working day, and the OAP manual v1.0.1. No GitHub repository URL/commit/PR or execution VM was provided or inspected; no application code built and no application tests run. This file is a snapshot, not remote project truth.

## Current truth to verify

- Repository: not yet identified in strategic conversation. Human will place package in repository root and approve baseline.
- Main SHA / open PRs / CI: unknown; verify live before WO-01.
- Execution VM / credentials / preflight: not verified. Human confirms boundary; executor handles routine setup within it.
- Implemented: constitution, product, architecture, data/API/test/deploy contracts, native JSON schema and synthetic fixture, planned work orders only.
- Missing: all software, tests/CI execution, Compose, evidence, approval.

## Mission and decisions

A browser-native, self-hosted, vector image annotator for domain experts. P0 is a single-user controlled prototype: JPEG/PNG, rectangle/circle/polygon, zoom/pan, selection/editing, names, nested groups, visibility, undo/redo, save/reopen and JSON export, in-memory continuity during backend restart. React/TS/Vite/Konva, FastAPI/Pydantic/Pillow/sqlite3, Nginx/Compose. SQLite image BLOBs + JSON; native coordinates and stable IDs, hierarchy independent of render order. No application authentication or public exposure. No durable offline recovery, group transforms or production claims.

## Next

After human approval and preflight, issue `work-orders/01-foundation.md` against verified current main. Run five bounded implementation PRs in sequence, then V-01 verification-only. Stop/repair if evidence fails. Timebox target 8 hours, not guaranteed. Do not add P1 before P0 gates pass. Human merge and release authority remains intact.

## WO-01 update (executor, 2026-12-14)

- Verified main SHA/date: `925d583` (2026-12-14), constitution merged via PR #1
  (branch `add-annotation-constitution`); tree clean before WO-01.
- Merged PRs / open PRs / CI links: PR #1 merged (constitution). WO-01 PR
  opened from `feature/01-foundation` (see that PR; CI status recorded in its
  run logs). No open PRs at start of WO-01.
- Acceptance IDs implemented and evidenced: none of P0-01..P0-13 yet
  (behavioral P0 acceptance starts in WO-02+). WO-01 scope evidence:
  shared fixture validates and all mandated invalid variants fail
  (`frontend/tests/domain/validation.test.ts`), document immutability and
  60-step history + redo invalidation + no-op behavior
  (`frontend/tests/domain/commands.test.ts`, `history.test.ts`), pure
  forward/inverse transforms with independent expected coordinates
  (`frontend/tests/domain/transforms.test.ts`), real backend scaffold tests
  (`backend/tests/test_health.py`), lint/typecheck/test/build baseline green
  locally; CI on push.
- Missing/failed/skipped/blocked evidence: browser E2E, Compose, outage and
  volume-survival evidence are OUT_OF_SCOPE for WO-01 (label: not implemented,
  not passed). Backend `/healthz` is provisionally 503 not_ready until WO-04.
- Approved deviations and risks: none. TypeScript pinned to 5.9.3 (5.x)
  because the pinned typescript-eslint 8.75.0 supports <6.1.0; Node pinned
  22.24.0. Known note: starlette 1.10.0 emits a deprecation warning about
  httpx (works; locked).
- Next recommended work order and prerequisites: WO-02 (canvas editor),
  after human merge of the WO-01 PR.
- Explicitly not next: WO-03/WO-04/WO-05, any P1 feature, constitution edits.


## WO-02 update — slice A1 fitted fixture (executor, 2026-12-14)

- Verified main SHA/date: `fa0a803` (2026-12-14, Merge PR #2 feature/01-foundation
  incl. WO-01 repairs 4f27dd2); tree clean before this slice.
- Merged PRs / open PRs / CI links: PR #2 (WO-01) merged. Branch
  `feature/02-canvas-editor` created from `main` (fa0a803); commit local only
  this slice (per work order: PR is opened by the following slice). No PR yet.
- Acceptance IDs implemented and evidenced: none of P0-01..P0-13 yet (fixture
  slice is scaffolding for them). Scope evidence: synthetic deterministic
  640×480 image generated in-memory (`frontend/src/editor/fixtureImage.ts`);
  React-Konva stage rendering it in one layer fitted via domain `fitToView`
  with ResizeObserver (`frontend/src/editor/FixtureCanvas.tsx`); gated on
  `import.meta.env.DEV && ?fixture=1` so normal App render path and production
  builds are unchanged (dead-code eliminated in the production bundle).
- Missing/failed/skipped/blocked evidence: browser E2E/Playwright, interactive
  tools, pan/zoom gestures — NOT IMPLEMENTED in this slice (next WO-02 slice).
  No new unit tests: this slice ships no new pure domain logic; fixture
  constants/dimensions are covered by the domain fixture tests.
- Approved deviations and risks: none. No npm dependencies added (Konva,
  React-Konva, React already locked in WO-01).
- Next: WO-02 slice B — Playwright setup + `npm run test:e2e` with
  deterministic fixture launch; then open the shared WO-02 draft PR.
- Explicitly not next: tools/gestures (select/draw/pan/zoom), WO-03/04/05.

## Update template

- Verified main SHA/date:
- Merged PRs / open PRs / CI links:
- Acceptance IDs implemented and evidenced:
- Missing/failed/skipped/blocked evidence:
- Approved deviations and risks:
- Next recommended work order and prerequisites:
- Explicitly not next:
