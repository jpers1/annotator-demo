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


## WO-02 update — slice A2 Playwright Chromium smoke test (executor, 2026-12-14)

- Verified base SHA/date: `c66ea0e` (WO-02 A1) on `feature/02-canvas-editor`;
  tree clean before this slice.
- Merged PRs / open PRs / CI links: PR #2 (WO-01) merged. This slice commits to
  `feature/02-canvas-editor` and opens the first shared WO-02 PR (draft, not
  merged). CI runs on push; final status recorded in the PR run logs.
- Acceptance IDs implemented and evidenced: none of P0-01..P0-13 yet (this is
  browser verification of the A1 fixture entry point, not the interactive
  editor). Scope evidence: `@playwright/test` 1.66.0 pinned exactly in
  `frontend/package.json` (its transitive `playwright`/`playwright-core` are
  not direct deps); `playwright.config.ts` (Chromium-only, own `e2e/` testDir,
  separate from Vitest's `tests/**` glob); `npm run test:e2e` = `playwright test`.
  One test (`e2e/fixture-smoke.spec.ts`) loads the real DEV `?fixture=1` route
  against the live Vite dev server, asserts the Stage fills the fixture
  wrapper's clientWidth/clientHeight, samples one opaque image pixel and one
  transparent letterbox pixel with independent expected coordinates
  (recomputed from the measured size + known palette, not read from app state),
  before and after a viewport resize, and asserts the refit changes stage
  dimensions (width decreases, height increases). `expect.poll` covers both the
  initial image decode and the post-resize refit.
- Missing/failed/skipped/blocked evidence: interactive tools (draw/select/
  pan/zoom), pointer gestures, model round-trip — NOT IMPLEMENTED (later
  WO-02 slices). No CI change in this slice (per work order).
- Documentation accuracy (corrected): the domain *fixture* tests
  (`frontend/tests/domain/fixture.test.ts`) validate the JSON document fixture
  and domain invariants; they do **not** test the generated canvas image
  (`src/editor/fixtureImage.ts`) — that image is exercised only by this A2
  Chromium smoke test. Current Vitest unit count is **115** (5 files); the
  earlier README "107" was stale and is now corrected.
- Approved deviations and risks: VM has no sudo for `npx playwright
  install-deps`; the three missing Chromium system libs (libnspr4, libnss3,
  libasound2t64) were installed into `~/.local/share/annotator-playwright`
  (apt-get download + dpkg-deb -x) and Chromium runs with
  `LD_LIBRARY_PATH` set to its `usr/lib/x86_64-linux-gnu`. This is VM-specific
  environment, kept OUT of repo config. No repository file references those
  VM-specific paths.
- Next: WO-02 slice B — interactive tools (select/rectangle/circle/polygon/
  pan/fit/undo/redo) + pointer-based Playwright tests; keep the shared draft PR
  open and update it.
- Explicitly not next: grouping/visibility (WO-03), persistence (WO-04),
  deployment (WO-05/06).

## WO-02 update — slice B1 Rectangle draw tool (executor, 2026-12-14)

- Verified base SHA/date: `476f5a9` (WO-02 A2, 2026-12-14) on
  `feature/02-canvas-editor`; tree clean before this slice.
- PR: same shared WO-02 draft PR #3 (`feature/02-canvas-editor` -> `main`),
  draft, not merged. CI runs on push; status recorded in the PR run logs.
- Acceptance IDs implemented and evidenced: canvas portion of P0-02/03 for
  rectangles only. Scope evidence: (1) pure `rectangleGeometryFromDrag`
  (`frontend/src/editor/rectangleGeometry.ts`) maps the two stage-local drag
  points through `screenToImage` + the fit transform, clamps endpoints to the
  image with `clampToImage`, normalizes corners (either drag direction), and
  reports sub-1-image-pixel drags as invalid — 6 focused Vitest cases
  (`frontend/tests/editor/rectangleGeometry.test.ts`) with one explicit
  transform and hand-computed expected geometry per case; (2)
  `FixtureCanvas.tsx` restructured to one fitted Konva `Group`
  (x/y = fit offset, scale = fit scale) containing the background image plus
  committed Rects at native image coordinates (Konva does not scale a node's
  own x/y by its own scale); one Rectangle toolbar button; transient draft
  preview (React state only); one `createShape` per completed left-button
  gesture committed through the existing `BoundedHistory` (one entry per
  gesture); Escape cancels the draft; committed rectangles render in document
  order with translucent fill + outline; the fixture image module stays
  passive. (3) One Playwright Chromium test
  (`frontend/e2e/rectangle-draw.spec.ts`) with real pointer input: reverse
  drag (bottom-right to top-left in image space) of a 300x200 rectangle at
  image (100,120) commits exactly one node with independently computed
  expected geometry within 1 image pixel, valid UUID, `parentId` null,
  `visible`, name `Rectangle`, image-bounded; the committed rectangle is
  verified to render by sampling its center pixel against the independent
  alpha-blend expectation over #cfd8e3 (within 5 RGB levels); an Escape
  cancellation during a second drag and a zero-area in-image click both leave
  the document byte-identical to the first commit. Model observation uses a
  hidden, read-only JSON `<output data-testid="fixture-model">` in the dev
  fixture (no window globals, DEV-gated, not in production bundles). The
  A2 fitted-fixture smoke test still passes unchanged.
- Missing/failed/skipped/blocked evidence: select/pan/zoom tools, circle and
  polygon drawing, selection, shape editing, undo/redo UI, multi-shape
  overlap render-order UI proof — NOT IMPLEMENTED (later WO-02 slices). No
  backend or CI changes in this slice.
- Approved deviations and risks: none. No new npm dependencies. The
  react-hooks v7 lint rule (refs during render) shaped the history hook
  (BoundedHistory instance in `useState`; present document mirrored in React
  state).
- Next: WO-02 slices — Select tool + topmost hit/drag, Circle and Polygon
  tools, zoom/pan/fit, selection highlight, undo/redo UI.
- Explicitly not next: grouping/visibility (WO-03), persistence (WO-04),
  deployment (WO-05/06).

## WO-02 update — slice B2 Undo/Redo buttons (executor, 2026-12-14)

- Verified base SHA/date: `2db3168` (WO-02 B1, 2026-12-14) on
  `feature/02-canvas-editor`; tree clean before this slice.
- PR: same shared WO-02 draft PR #3 (`feature/02-canvas-editor` -> `main`),
  draft, not merged. CI runs on push; status recorded in the PR run logs.
- Acceptance IDs implemented and evidenced: undo/redo portion of the WO-02
  canvas acceptance for the rectangle tool (one gesture = one history step,
  model-command history, no transient viewport state). Scope evidence:
  (1) `useFixtureHistory` in `frontend/src/editor/FixtureCanvas.tsx` now
  exposes `undo`/`redo` (call `line.undo()`/`line.redo()` on the existing
  `BoundedHistory` and mirror the returned snapshot into React state — same
  pattern as `commit`, no new history implementation) plus `canUndo`/
  `canRedo`; the Rectangle-tool commit path re-syncs the mirrored present so
  the button disabled states stay correct after a draw. (2) Two toolbar
  buttons `Undo`/`Redo` (`data-testid="history-undo"`/`"history-redo"`) with
  `disabled` bound to `canUndo`/`canRedo` and a muted disabled style in
  `index.css`. No keyboard shortcuts were added (out of scope here). (3) One
  short Playwright Chromium test added to the existing
  `frontend/e2e/rectangle-draw.spec.ts`, reusing its coordinate/model helpers
  (measured stage box + fitToView math + the hidden read-only
  `data-testid="fixture-model"` output): draws two rectangles (reverse
  drags at known image coordinates, within 1 image px), asserts Undo once
  leaves exactly the first rectangle (byte-identical node), Redo restores
  the exact two-node document, then a second Undo plus a new draw leaves the
  document with the first rectangle + the new rectangle, the undone second
  rectangle gone, and Redo disabled (redo tail invalidated). Button
  enabled/disabled state asserted at each step. No new unit tests: the
  `BoundedHistory` undo/redo semantics (including redo invalidation) are
  already covered by the existing domain history tests, and this slice adds
  no new pure domain logic.
- Missing/failed/skipped/blocked evidence: select/pan/zoom tools, circle and
  polygon drawing, selection, shape editing, keyboard shortcuts — NOT
  IMPLEMENTED (later WO-02 slices). No backend or CI changes in this slice.
- Approved deviations and risks: none. No new npm dependencies.
- Next: WO-02 slices — Select tool + topmost hit/drag, Circle and Polygon
  tools, zoom/pan/fit, selection highlight.
- Explicitly not next: grouping/visibility (WO-03), persistence (WO-04),
  deployment (WO-05/06).

## Update template

- Verified main SHA/date:
- Merged PRs / open PRs / CI links:
- Acceptance IDs implemented and evidenced:
- Missing/failed/skipped/blocked evidence:
- Approved deviations and risks:
- Next recommended work order and prerequisites:
- Explicitly not next:
