# WO-02 — Local graphical annotation editor

**Timebox target:** 2 hours.  
**PR branch suggestion:** `feature/02-canvas-editor`.

## Governing instructions and current state

Read `AGENTS.md`, `docs/PRODUCT.md`, `ARCHITECTURE.md`, `DATA_MODEL.md`, `TEST_STRATEGY.md` and schema/fixture. WO-01 must have been human-merged; verify live main, clean tree, commit/CI and actual domain interfaces before editing. Report baseline differences instead of assuming prior report true. Follow constitution workflow and VM boundary.

## Goal and scope

Implement the primary canvas on a synthetic 640×480 local demo image for development/test only. It must use the real domain model and commands, not separate mock annotations. WO-04 will replace normal startup with the image chooser/list and actual backend. No production demo auto-loaded or fake save status.

- Use React-Konva with background image and ordered visible shape layers. Keep decoded image and viewport separate from model. Fit to available area on open; wheel zoom relative to cursor, Pan tool or held Space drag; resize viewport without geometry mutation. Clear status/zoom. Use image-space inverse transform, not screen/device-pixel values.
- Select mode: shape hit selects topmost visible, background clears; highlight selected shape and show name in workspace status/overlay. Implement single-shape dragging for all types. Rectangle and circle resize with handles, no rotation or flips, normalize Konva scale into plain geometry; circle remains circular. Polygon drag translates all vertices. Invalid edits revert or clamp with status. Preview/draft transient; commit one history step on completion.
- Draw rectangles by opposite corners in either direction, circles by center + radius, polygons by sequential clicks and Enter or Finish (no closing repeated point). Escape cancels. New shapes appended/root, selected and named; allow overlap with translucent fill and visible outlines. Prevent conflicting input modes. Buttons for select, rectangle, circle, polygon, pan, fit, undo/redo; basic desktop layout and status.
- Add actual Playwright Chromium setup, `npm run test:e2e`, deterministic synthetic-image launch and browser tests. Local fixture mode is dev/test only; no test-only state injection required to exercise pointer paths. Export/model observation for tests may be a dev/test-only diagnostic or normal domain output; do not introduce production debug globals. WO-04 must use real API-backed acceptance, not mocked persistence.

## Acceptance criteria

Demonstrate P0-02/03 and canvas portions of P0-04/05/06/09/12: draw all shapes on known positions; overlap; select topmost; move each; resize rect/circle; pan/zoom/fit; preserve geometry during resize; undo/redo; Escape cancellation; invalid bounds never committed. Test independent expected pixel coordinates (<=1 px browser tolerance). One gesture = one history step. Existing model tests remain green. UI screenshot at desktop 1280×800; report limitations honestly.

## Non-goals

No group/tree UI, Shift-multi-selection beyond local single-selection, full shortcut set, persistence/network, file uploads, production deployment, polygon vertex editing, group transforms, other shapes, additional frameworks. Do not write a custom rendering engine or serialize Konva. Do not change API/schema unless human approves a strategic change.

## Verification

Run frontend lint/typecheck/unit/build and `npm run test:e2e` (real Chromium; install browser in approved VM), backend prior regression checks if touched or required by CI, `git diff --check`. Tests cover drawing direction, polygon finish/cancel, movement/resize, viewport invariants, overlap and undo/redo. Include exact command/count/CI and screenshot evidence, not just demo claims. Document launch and fixtures. Follow constitution report format.

## Deliverable

One PR for the functional local graphical editor, no merge. If prior model interface lacks necessary behavior, make only scoped pure additions with tests; report them. Next WO-03 after human review/merge.
