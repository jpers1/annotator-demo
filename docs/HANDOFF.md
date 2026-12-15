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

## WO-02 update — slice C1 wheel zoom + Fit (executor, 2026-12-14)

- Verified base SHA/date: `df7926c` (WO-02 B2, 2026-12-14) on
  `feature/02-canvas-editor`; tree clean before this slice.
- PR: same shared WO-02 draft PR #3 (`feature/02-canvas-editor` -> `main`),
  draft, not merged. CI runs on push; status recorded in the PR run logs.
- Acceptance IDs implemented and evidenced: wheel-zoom/fit portion of the
  WO-02 canvas acceptance and the browser half of P0-02 (wheel zoom around
  the cursor, Fit, stored geometry compared before/after; pan and resize
  cases remain for later slices). Scope evidence: (1) `FixtureCanvas.tsx`
  wheel handling — a native non-passive `wheel` listener on the canvas
  wrapper calls `event.preventDefault()` (no page scroll over the canvas),
  maps the pointer to stage-local CSS pixels (border-box position minus
  the wrapper's `clientLeft`/`clientTop`), computes a bounded candidate
  scale (per-notch `x1.125` from `deltaY/100`, clamped to 25%–800% of the
  current fit scale — local editor constants) and applies the existing
  domain `zoomAtPoint` through a functional `setView` setter so rapid wheel
  events compose; the view transform stays out of the `BoundedHistory`
  model line (invariant 4). (2) A Fit toolbar button
  (`data-testid="view-fit"`) restoring `fitToView` over the wrapper's live
  measured dimensions (same source as the initial fit/ResizeObserver
  refits), and a zoom % in the fixture status line (current scale over fit
  scale, 100% = fitted view). (3) Wheel and Fit are both suppressed while a
  rectangle draft is in progress so the gesture's endpoints are mapped in
  the same view (invariant 2). (4) A read-only, hidden, DEV-gated
  `<output data-testid="fixture-viewport">` (scale/offsets/zoom%) so e2e
  can observe the view without app globals. (5) One short Playwright
  Chromium case (`frontend/e2e/zoom-fit.spec.ts`): initial fit at 100%
  (independent fitToView math), one off-center `page.mouse.wheel` step with
  polling (wheel does not await render) where `(cursor-offset)/scale`
  before and after names the same image point (1 CSS px between the two
  measurement chains), one stable stripe-center pixel check under the
  observed zoomed transform, Fit restoring the initial fitted view, and a
  byte-identical model output before/after. The existing transform unit
  tests (`tests/domain/transforms.test.ts`: `zoomAtPoint` anchor
  invariance, `fitToView` letterboxing) already cover the pure math; no new
  unit tests were added in this slice.
- Missing/failed/skipped/blocked evidence: select/pan tools (pan remains
  explicitly out of scope for this slice), circle and polygon drawing,
  selection, shape editing, keyboard shortcuts — NOT IMPLEMENTED (later
  WO-02 slices). No backend or CI changes in this slice.
- Approved deviations and risks: none. No new npm dependencies. Zoom bounds
  (25%–800% of fit) and the 1.125 per-notch step are local fixture-editor
  constants per scope guidance; the domain helpers stay bound-free and are
  reused directly.
- Next: WO-02 slices — Select tool + topmost hit/drag, pan tool, Circle and
  Polygon tools, selection highlight.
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

## WO-02 update — slice C2 Pan tool + held-Space temporary Pan (executor, 2026-12-14)

- Verified base SHA/date: `18bdfdf` (WO-02 C1, 2026-12-14) on
  `feature/02-canvas-editor`; tree clean before this slice.
- PR: same shared WO-02 draft PR #3 (`feature/02-canvas-editor` -> `main`),
  draft, not merged. CI runs on push; status recorded in the PR run logs.
- Acceptance IDs implemented and evidenced: pan portion of the WO-02 canvas
  acceptance and the browser pan half of P0-02 (stored geometry compared
  before/after pan). Scope evidence: (1) `FixtureCanvas.tsx` adds a `pan`
  tool to the `Tool` union, a `PanState` (stage-local start + running delta),
  a `spacePan` boolean, and a `Pan` toolbar button
  (`data-testid="tool-pan"`). Held Space (window keydown/keyup + blur
  listeners, `preventDefault` on keydown) arms a temporary Pan from any tool;
  a left-button pointer down starts a pan gesture when the Pan tool or held
  Space is active (suppressing Rectangle draft creation). Pointer positions
  are computed from the native `MouseEvent`'s `clientX/clientY` relative to
  the stage canvas's `getBoundingClientRect()` (exact, no Konva animation
  frame lag — the previous `stage.getPointerPosition()` lagged by one frame,
  compounding the offset delta). The running pan translates ONLY the view
  offset by the incremental stage-local pointer delta via a functional
  `setView` (the scale is untouched — the view is a pure translation); the
  `appliedPanDeltaRef` ensures each pointer move applies only the incremental
  change, not the cumulative delta from the gesture start. The view stays
  out of the `BoundedHistory` model line (invariant 4). (2) One short
  Playwright Chromium case (`frontend/e2e/pan.spec.ts`): two independent
  Pan-tool drags with known stage-local deltas (+120,-40) and (-70,+90)
  each shift only the view offset by the same delta (scale unchanged at
  100%, document byte-identical); Fit restores the fitted view; a held-Space
  drag with the Rectangle tool active pans (independent offset delta, no
  rectangle created); after releasing Space (keyup) a Rectangle drag commits
  exactly one rectangle (Rectangle tool works again). All observed through
  the read-only dev viewport + model outputs; no new unit tests (no new pure
  domain logic).
- Missing/failed/skipped/blocked evidence: select tool + topmost hit/drag,
  circle and polygon drawing, selection, shape editing, keyboard shortcuts —
  NOT IMPLEMENTED (later WO-02 slices). No backend or CI changes in this
  slice.
- Approved deviations and risks: none. No new npm dependencies. The
  `stagePointerPosition` helper (Konva `getPointerPosition`) was replaced by
  `eventPointerPosition` (native MouseEvent) for all gesture handlers to fix
  a one-frame pointer lag that compounded pan offset deltas; the Rectangle
  draw path now also uses the exact native-event position.
- Next: WO-02 slices — Select tool + topmost hit/drag, Circle and Polygon
  tools, selection highlight.
- Explicitly not next: grouping/visibility (WO-03), persistence (WO-04),
  deployment (WO-05/06).

## WO-02 update — slice D Circle draw tool (executor, 2026-12-14)

- Verified base SHA/date: `598e6a3` (WO-02 C2, 2026-12-14) on
  `feature/02-canvas-editor`; tree clean before this slice.
- PR: same shared WO-02 draft PR #3 (`feature/02-canvas-editor` -> `main`),
  draft, not merged. CI runs on push; status recorded in the PR run logs.
- Acceptance IDs implemented and evidenced: circle portion of the WO-02
  canvas acceptance and P0-02/03 for circles. Scope evidence: (1) pure
  `circleGeometryFromDrag` (`frontend/src/editor/circleGeometry.ts`) maps the
  drag start to the image-space center (`screenToImage` + `clampToImage`) and
  the clamped radial distance to the drag endpoint to the radius, clamped to
  the nearest image edge (DATA_MODEL.md: cx±radius within [0,W], cy±radius
  within [0,H], radius >= 1 image pixel) — 7 focused Vitest cases
  (`frontend/tests/editor/circleGeometry.test.ts`) with explicit transforms
  and hand-computed expected geometry (clamped and unclamped radii,
  direction independence, sub-pixel rejection, image-corner drag). (2)
  `FixtureCanvas.tsx` adds a `circle` tool to the `Tool` union, a Circle
  toolbar button beside Rectangle (`data-testid="tool-circle"`), reuses the
  existing left-drag draft path (start = center, end = radial point) and the
  transformed Konva group: transient dashed preview, Escape cancels, one
  `createShape` + one `BoundedHistory` entry on pointer up; committed circles
  render in the shared document order with rectangles (both from the same
  filtered `document.nodes` order), translucent green fill + outline.
  Rectangle, Pan, Zoom and Fit behavior is unchanged (all five pre-existing
  Chromium tests + the new one pass). (3) One short Playwright Chromium case
  (`frontend/e2e/circle-draw.spec.ts`, helpers copied from the rectangle
  spec): a real pointer drag with the Circle tool commits exactly one circle
  whose independently expected center (200,150) and radius (10·√34) match
  within 1 image pixel (name/id/bounds checked via the hidden read-only
  fixture model output), then a second draft is cancelled with Escape and the
  document stays byte-identical.
- Missing/failed/skipped/blocked evidence: select tool + topmost hit/drag,
  polygon drawing, selection, shape editing, keyboard shortcuts — NOT
  IMPLEMENTED (later WO-02 slices). No backend or CI changes in this slice.
- Approved deviations and risks: none. No new npm dependencies. Radius is
  clamped (not rejected) to the nearest image edge; sub-1-image-pixel
  radii are rejected (document untouched), matching DATA_MODEL.md
  "final command clamps an operation if straightforward".
- Next: WO-02 slices — Select tool + topmost hit/drag, Polygon tool,
  selection highlight.
- Explicitly not next: grouping/visibility (WO-03), persistence (WO-04),
  deployment (WO-05/06).


## WO-02 update — slice E Polygon draw tool (executor, 2026-12-14)

- Verified base SHA/date: `6def1e5` (WO-02 D, 2026-12-14) on
  `feature/02-canvas-editor`; tree clean before this slice.
- PR: same shared WO-02 draft PR #3 (`feature/02-canvas-editor` -> `main`),
  draft, not merged. CI runs on push; status recorded in the PR run logs.
- Acceptance IDs implemented and evidenced: polygon portion of the WO-02
  canvas acceptance and P0-02/03 for polygons. Scope evidence: (1) pure
  `polygonClickToImage` / `polygonAppendClick`
  (`frontend/src/editor/polygonGeometry.ts`): each click is stored in IMAGE
  coordinates at click time through the CURRENT view (`screenToImage`;
  never clamped — out-of-image clicks return null and are ignored), and a
  click duplicating a recorded vertex is ignored (no repeated closing
  point); 7 focused Vitest cases
  (`frontend/tests/editor/polygonGeometry.test.ts`) with explicit
  transforms and hand-computed image geometry (mapping, inclusive bounds,
  out-of-image null, append/duplicate/closing-point). (2)
  `FixtureCanvas.tsx` adds a `polygon` tool + Finish button
  (`data-testid="tool-polygon"` / `polygon-finish`) beside Rectangle and
  Circle: a left-button click records one image-space vertex through the
  live view transform (the draft keeps image vertices only — no screen
  positions or frozen transform); the preview is a transient open
  `Konva.Line` plus per-vertex markers that never commits; Escape cancels;
  Enter or Finish commits ONCE through the existing `createShape`
  (the command's `geometryError` rejects incomplete <3 / duplicate /
  out-of-bounds / zero-area and leaves the document byte-identical) + one
  `BoundedHistory` entry. Pan priority: the Pan tool or held Space pans and
  never records a vertex. Stage `mouseLeave` cancels only the active
  drag/pan — a polygon draft survives the pointer leaving the Stage so the
  Finish button is reachable (Escape / tool switching still cancel).
  Committed polygons render with `Konva.Line` (closed, translucent purple
  fill + outline) in the shared document order, mixed with rectangles and
  circles. Rectangle, Circle, Pan, Zoom and Fit behavior is unchanged (all
  six pre-existing Chromium tests + the new one pass). (3) One short
  Playwright Chromium case (`frontend/e2e/polygon-draw.spec.ts`, helpers
  copied from the other draw specs): three real clicks commit a triangle
  via Enter whose vertices match independently expected image coordinates
  within 1 px (name/id/order/bounds/no-closing-point checked via the
  hidden read-only fixture model output); the committed polygon renders
  (independent interior-pixel check); a 2-vertex Enter is rejected
  (byte-identical document, draft dropped) and a fresh 3-click gesture
  commits "Polygon 2" with the Finish BUTTON (pointer leaves the Stage —
  draft preserved); a letterbox click is ignored (no vertex, Finish
  disabled); a closing-point click is ignored (draft stays at 2 distinct
  vertices, Enter rejects); Escape cancels; a held-Space drag pans
  (independent offset delta, scale 100%) and records no vertex.
- Missing/failed/skipped/blocked evidence: select tool + topmost hit/drag,
  selection, shape editing, keyboard shortcuts — NOT IMPLEMENTED (later
  WO-02 slices). Desktop UI screenshot deferred to the final visual
  evidence slice (work order). No backend or CI changes in this slice.
- Approved deviations and risks: none. No new npm dependencies. Out-of-image
  clicks are ignored (not clamped) per slice review: the v1 contract bounds
  every vertex, so such clicks can never contribute a valid vertex.
- Next: WO-02 slices — Select tool + topmost hit/drag, selection highlight,
  final visual evidence (desktop 1280x800 screenshot).
- Explicitly not next: grouping/visibility (WO-03), persistence (WO-04),
  deployment (WO-05/06).


## WO-02 update — slice F Select tool (executor, 2026-12-14)

- Verified base SHA/date: `9355000` (WO-02 E, 2026-12-14) on
  `feature/02-canvas-editor`; tree clean before this slice.
- PR: same shared WO-02 draft PR #3 (`feature/02-canvas-editor` -> `main`),
  draft, not merged. CI runs on push; status recorded in the PR run logs.
- Acceptance IDs implemented and evidenced: select portion of the WO-02
  canvas acceptance and P0-04 (topmost hit, background clear; tree access,
  Shift-click and screenshot still later slices) and P0-05 (selected name
  displayed). Scope evidence: (1) `FixtureCanvas.tsx` adds a Select tool
  (the default, with its own toolbar button `data-testid="tool-select"`):
  a left-button press in Select mode sets `selectedId` to Konva's own hit
  result — `evt.target.id()` (the topmost LISTENING node under the pointer;
  committed shapes carry their native Konva id = the document node's stable
  UUID, the Stage/background carries an empty id and clears the selection).
  The select branch sits in `beginGesture` immediately after the pan
  branch (Pan-tool or held-Space pan takes priority in EVERY tool, so a pan
  press never selects or clears). Committed shapes render with a distinct
  un-dashed highlight outline (`#f97316`, 2.5px) when selected and the
  status line names the selected shape. Draft previews (rectangle/circle
  drag and polygon clicks/markers) are `listening={false}` so they are
  never hit-testable. A newly committed shape (rectangle/circle/polygon)
  selects itself (the appended node's id). The selection is transient
  viewport state (like the tool and view transform): it never enters the
  model history, and the displayed selected node is derived from
  `document.nodes` on render (a stale id renders nothing); the Undo/Redo
  buttons clear the id when the restored document (read from
  `history.line.getPresent()`) lacks the shape. The Rectangle tool button
  now also cancels any running gesture on switch (consistent with the
  other tool buttons). (2) One short Playwright Chromium case
  (`frontend/e2e/select.spec.ts`): a real-pointer rectangle drag commits a
  rectangle, a real-pointer circle drag commits an OVERLAPPING circle
  (later in document order = topmost); with Select active, a real click in
  the rectangle-only region selects the rectangle, a real click in the
  overlap region selects the LATER shape (circle — Konva's actual topmost
  hit), and a real click on the letterbox background clears the selection;
  the document stays byte-identical across every selection change; a fresh
  rectangle commits and selects itself; Undo (which removes the selected
  shape) clears the selection and Redo restores the shape without
  re-selecting it.
- Missing/failed/skipped/blocked evidence: shape editing (move/resize),
  keyboard shortcuts, Shift multi-selection, tree access to a lower
  overlapping shape, desktop 1280x800 selection screenshot — NOT
  IMPLEMENTED (later WO-02 slices). No backend or CI changes in this
  slice.
- Approved deviations and risks: none. No new npm dependencies.
- Next: WO-02 slices — shape editing (move/resize), final visual evidence
  (desktop 1280x800 screenshot).
- Explicitly not next: grouping/visibility (WO-03), persistence (WO-04),
  deployment (WO-05/06).

## WO-02 update — slice G Move selected shape (executor, 2026-12-14)

- Verified base SHA/date: `aff7acb` (WO-02 F, 2026-12-14) on
  `feature/02-canvas-editor`; tree clean before this slice.
- PR: same shared WO-02 draft PR #3 (`feature/02-canvas-editor` -> `main`),
  draft, not merged. CI runs on push; status recorded in the PR run logs.
- Acceptance IDs implemented and evidenced: move portion of the WO-02 canvas
  acceptance ("move each" / single-shape dragging for all types) and the
  browser half of P0-05/06 (move each shape; one gesture = one history step;
  invalid edits reverted with status). Scope evidence: (1) `FixtureCanvas.tsx`
  (slice G) enables Konva's native `draggable` on the SINGLE selected
  committed shape only, in Select mode and only when pan is not armed (the
  Pan tool or held Space keep priority and never start a shape drag). The
  transient drag is Konva's own node position (no new gesture framework);
  nothing commits during the drag. On `dragend` the image-space translation is
  the dragged node's LOCAL x/y minus the authoritative model position for the
  kind (rect `{x,y}`, circle `{x:cx,y:cy}`, polygon origin `{0,0}` with
  absolute points) — a plain image-space translation correct at any zoom
  because the viewport transform sits on the parent fitted `Group`. The
  renderer position is restored explicitly to that authoritative model
  position (a plain Konva `position`) before committing, so the model — not the
  transient node — is the source of truth (invariant 1). A single existing
  `moveShape` runs on the present document and, only when valid, is committed
  once through the existing `BoundedHistory` (one gesture = one history step,
  invariant 4); a rejected move (the shape would leave the image) is NOT
  committed — the document stays byte-identical and a short auto-clearing
  status is shown. No resize and no new tooling were added. (2) One focused
  Playwright Chromium case (`frontend/e2e/select-move.spec.ts`, helpers
  self-contained like the other draw specs): commits a rectangle, a circle and
  a polygon at known positions, zooms the view to a non-1 scale via the wheel
  (the view is read from the read-only dev viewport output), then for each kind
  selects the single shape (real pointer click) and moves it by a real
  left-button drag, asserting the committed geometry equals the independently
  expected image-space translation (delta / current scale) within 1 image
  pixel (rect x/y, circle cx/cy + radius, every polygon vertex). The three
  moves add exactly three undo entries: three Undos restore the pre-move
  byte-identical document and one Redo restores the first move only. A
  rejected move (circle center dragged to image x=620 so cx+r > 640) leaves the
  document byte-identical and shows a short status.
- Missing/failed/skipped/blocked evidence: shape RESIZE (rect/circle handles),
  keyboard shortcuts, Shift multi-selection, tree access to a lower overlapping
  shape, desktop 1280x800 selection screenshot — NOT IMPLEMENTED (later WO-02
  slices). No backend or CI changes in this slice.
- Approved deviations and risks: none. No new npm dependencies.
- Next: WO-02 slices — shape editing (resize), final visual evidence (desktop
  1280x800 screenshot).
- Explicitly not next: grouping/visibility (WO-03), persistence (WO-04),
  deployment (WO-05/06).

## WO-02 update — slice H Resize selected rectangle (executor, 2026-12-14)

- Verified base SHA/date: `6e66f6a` (WO-02 G, 2026-12-14) on
  `feature/02-canvas-editor`; tree clean before this slice.
- PR: same shared WO-02 draft PR #3 (`feature/02-canvas-editor` -> `main`),
  draft, not merged. CI runs on push; status recorded in the PR run logs.
- Acceptance IDs implemented and evidenced: rectangle-resize portion of the
  WO-02 canvas acceptance ("Rectangle and circle resize with handles, no
  rotation or flips, normalize Konva scale into plain geometry; invalid edits
  revert or clamp with status; one gesture = one history step") — RECTANGLE
  only in this slice (circle/polygon resize are later slices). Evidence:
  (1) one Konva `Transformer` in `frontend/src/editor/FixtureCanvas.tsx`, a
  SIBLING of the scaled image `Group` inside the existing `Layer` (its anchors
  render in stage coordinates, so the handles keep a constant on-screen size
  at any zoom). It is attached to the native selected rectangle through the
  Stage/shape id (the document node's stable UUID) in an effect keyed on the
  selection/tool; `rotateEnabled={false}`, `flipEnabled={false}`,
  `keepRatio={false}` and `ignoreStroke` keep it a plain 8-handle resize (no
  rotation, no flips/mirrors, independent edges, anchor hit regions exactly
  covering the native geometry); `onMouseDown` cancels bubbling so an anchor
  press (empty Konva id) never reaches the Stage hit-test and clears the
  selection. While a handle is dragged, the native rectangle's local x/y and
  unit scaleX/scaleY are the transient preview (local image units — the
  viewport scale is on the parent fitted group, so the math is zoom-
  independent, invariant 2). On `transformend` (the Transformer's own event,
  whose `evt.target` is the attached shape) the geometry is read in local
  image units — x/y from the node position, width/height = model size times
  the node's unit scale — the node's position and scale are restored to the
  authoritative model state BEFORE committing or reverting, and a single
  existing `updateShapeGeometry` runs on the present document: only a valid,
  bounded result is committed once through the existing `BoundedHistory`
  (one gesture = one history step, invariant 4); a rejected result is NOT
  committed — the document stays byte-identical, the renderer is restored to
  the model and a short auto-clearing status is shown. Circle and polygon
  resizing are out of scope (the Transformer attaches to a rectangle only);
  dragging (slice G), pan and the draw tools are undisturbed. (2) One focused
  Playwright Chromium case (`frontend/e2e/rectangle-resize.spec.ts`, helpers
  self-contained like the other draw specs): commits one rectangle at a known
  position, selects it (real pointer click), zooms the view to a non-1 scale
  via the wheel, then drags the ACTUAL bottom-right Transformer handle (with
  `ignoreStroke` and no explicit padding, the anchor's center is exactly the
  projected native box corner) to an independently computed viewport point,
  asserting all FOUR native committed values (x, y, width, height — each
  expected value computed independently from the handle drag delta / current
  scale) within 1 image pixel. The resize adds exactly one undo entry: one
  Undo restores the pre-resize document byte-identical (full model text
  comparison) and one Redo restores the resized geometry. An invalid resize
  (bottom-right handle dragged past the image's bottom edge so y + height >
  480) never changes the model: the document stays byte-identical, a short
  status is shown, and the next gesture still works from the restored
  geometry (the transient Konva scale was reset after the rejected attempt).
- Missing/failed/skipped/blocked evidence: CIRCLE and POLYGON resize,
  keyboard shortcuts, Shift multi-selection, tree access to a lower
  overlapping shape, desktop 1280x800 resize screenshot — NOT IMPLEMENTED
  (later WO-02 slices). No backend or CI changes in this slice.
- Approved deviations and risks: none. No new npm dependencies (the Konva
  `Transformer` ships with the already-pinned konva 10.14.0 / react-konva
  19.3.2).
- Next: WO-02 slices — circle/polygon resize (if in scope), final visual
  evidence (desktop 1280x800 screenshot).
- Explicitly not next: grouping/visibility (WO-03), persistence (WO-04),
  deployment (WO-05/06).


## WO-02 final evidence — slice J (executor, 2026-12-14)

- PR #3 (draft, branch `feature/02-canvas-editor` -> `main`) final SHA:
  see the J commit (this evidence run). CI on push: frontend job
  (lint/typecheck/test/build + locked Playwright Chromium e2e) and backend
  job (ruff + pytest) — the previous verified run 49378373610 was green
  including all eleven Chromium tests; the new SHA's CI is recorded on the
  PR (checked at review, not awaited in the report).
- WO-02 canvas scope is complete for the work order: Select (topmost hit,
  background clear), Rectangle/Circle/Polygon drawing, move, rectangle and
  circle resize (one Konva Transformer), Pan (tool + held Space), wheel
  zoom + Fit, Undo/Redo. Final slice J is text/docs/visual only: App.tsx
  fixture copy updated (dev-only gate kept), README scope + browser run
  instructions updated and outdated counts/step lists removed, PR title/
  body updated for the whole editor (draft kept). No code feature, CI,
  lock or dependency change in this slice.
- Browser evidence: a real Playwright Chromium screenshot at desktop
  1280×800 of the dev fixture (`npm run dev` + `?fixture=1`) with an
  overlapping rectangle, circle and polygon drawn by actual pointer
  gestures and one selected shape. Captured with a one-off local
  Playwright script (no new committed spec) and saved OUTSIDE git at
  `/home/ubuntu/supervision/wo02-editor-1280x800.png`. Generated
  screenshots and `test-results/` are not committed.
- Verification counts are reported per run in the PR report / CI logs, not
  pinned in the README (frontend Vitest, backend pytest, Playwright
  Chromium e2e). Production startup still serves the WO-01 scaffold (no
  production demo auto-load); backend `/healthz` stays 503 not_ready and
  persistence is WO-04 — unchanged.
- Next: human review/merge of the WO-02 draft PR, then WO-03. Not this
  work order: polygon resize, keyboard shortcuts, grouping/visibility,
  persistence, deployment.
