# WO-03 — Hierarchy, editing controls and keyboard workflow

**Timebox target:** 1.25 hours.  
**PR branch suggestion:** `feature/03-hierarchy-ux`.

## Governing instructions and current state

Read `AGENTS.md`, product, model, architecture and test contracts. WO-02 must be merged by human; verify actual current remote main SHA, changes, tests/CI and existing editor input paths. Report discrepancy. Start one branch and preserve WO-02 behavior.

## Goal and scope

Turn the canvas into a usable semantic annotation workspace while keeping the pure document model authoritative. Implement missing P0 domain commands and tree/interaction controls:

- Hierarchical DOM tree with labels/type, expand/collapse, active selection and visibility toggles; names editable in native field for one selected shape/group. Duplicate names allowed. Selected visible shape name remains visible in status/overlay.
- Shift-click canvas/tree toggles multiple selections. Topmost visible canvas selection; covered shape selectable via tree. Group two or more selected siblings only; reject mixed parents/depth/node cap; nested groups; ungroup one group promoting direct children; preserve all existing shape geometry and relative render order. Tree supports selecting groups only in tree, not canvas; no group/batch geometry transforms.
- Hide/reveal any node; inherit effective visibility, preserve descendant flags, remove hidden shapes from hits/transforms. Delete selected shape(s); selected group subtree deletion confirmation with cancel. Empty groups allowed. Keep selection sane across delete/undo/redo; view-only operations not history. Undo/redo all edits, single gesture entry; ensure history retains 50 edits.
- Complete required shortcut set in P0-12 (V/R/C/P/H, Space, Escape, Enter, Delete/Backspace, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y, Ctrl/Cmd+S). Save shortcut may route through the future save callback and be disabled/clearly unavailable until WO-04; never pretend persistence. Do not intercept text-editing keys in name field. Compact labeled DOM controls and status. No polished design system.

## Acceptance criteria

P0-04/05/07/08/09 and editing portions of P0-06/12. Create named nested hierarchy; verify group/ungroup leaves shape coordinates and render order equal to prior state; hide/reveal ancestor and preserve child's own visibility; confirm/cancel subtree deletion; multi-selection and name editing; undo/redo group/rename/hide/delete; keyboard input guards. Use independent model and browser assertions; include desktop screenshot.

## Non-goals

No network/backend persistence, project management, JSON import/export (WO-04 export), auth, styling editor, drag/drop reparenting, reorder UI, group transform, polygon vertex editing, collaboration or new geometry. No broad refactor of canvas or schema.

## Verification

Run frontend `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, `npm run test:e2e`; backend regression as applicable/CI; `git diff --check`. Add domain tests for grouping, invalid hierarchy, effective visibility, order/geometry, undo/redo and browser tests for tree + shortcut behavior. Verify previous canvas tests remain green. Report exact commands, counts and CI, screenshot, known missing persistence. Update docs/README actual scope. One PR, no merge.

## Deliverable

Review-ready hierarchy/UX PR. Next WO-04 only after human merge.
