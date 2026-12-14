# Product baseline — P0

## Purpose and audience

The long-term product is a professional, ergonomic image annotation platform for computer vision projects. Human domain experts need to draw regions quickly and organize them into named, nested semantic structures. The P0 prototype is an evolutionary vertical slice, not a throwaway demonstration or a production MVP. Use desktop mouse/keyboard on current Chromium; other browsers, mobile and tablets are unverified. The first milestone uses one active document, one operator and one server.

## Required workflow and acceptance criteria

The following identifiers are binding and map to tests in `TEST_STRATEGY.md`. All P0 items are required for an unqualified P0-complete recommendation.

| ID | Required behavior |
|---|---|
| P0-01 | Launch the browser workspace; upload an accepted JPEG/PNG through a local file picker, view it without alteration, and reopen previously uploaded images from a server list. A newly uploaded image has an empty document. A rejected upload shows an actionable error. |
| P0-02 | Fit image to viewport, zoom with mouse wheel relative to cursor, and pan using the Pan tool or held Space. Resize browser without changing any saved geometry. Show current zoom. |
| P0-03 | Create an axis-aligned rectangle by dragging corners, a circle by dragging from center, and a polygon by clicking at least three vertices then Enter or Finish. Escape cancels the draft without changing history. Invalid geometry is rejected; release inside/outside behavior follows the bounds contract. |
| P0-04 | Show overlapping shapes above the image with translucent fills, visible outlines and distinct selection state. Select by clicking shape or tree row, Shift-click to toggle multi-selection. Background click clears selection in Select mode. Newly drawn shapes appear at top of render order and are selected. |
| P0-05 | Rename selected shape or group through a DOM name field; display names and type in the tree. Duplicate names are allowed; identity is never the name. Display the single selected visible shape's name in/near the canvas overlay or workspace status. |
| P0-06 | Move each visible shape by drag, resize a single rectangle and circle with handles (circle stays a circle; no rotation), and delete selection. Polygon movement translates every vertex; vertex editing is optional beyond P0. Commit one undo step per completed gesture; invalid edits are not saved. |
| P0-07 | Group two or more selected siblings (shapes and/or groups) under a new named group; ungroup one selected group, promoting its immediate children to its parent. Groups can nest. Tree supports expand/collapse, selection and rename. Group/ungroup must not alter any geometry or shape render order. Delete a selected group only after confirmation and remove its subtree; ungroup is the non-destructive alternative. |
| P0-08 | Toggle visibility of shapes/groups in the tree. A hidden ancestor hides descendants; hiding does not mutate their visibility flags. Hidden shapes cannot receive canvas hits or geometry edits, but tree controls can still rename, regroup, ungroup or reveal them. |
| P0-09 | Undo and redo all committed document edits including create, move, resize, rename, delete, grouping and visibility; at least 50 history steps in the active session. New edits after undo discard the redo tail. No history for zoom, selection or incomplete gestures. |
| P0-10 | Save the current document explicitly, persist in SQLite, and reopen after a browser reload with the same IDs, names, visibility, coordinates, hierarchy and render order. Export a lossless native annotation JSON file locally (not image bytes). Show dirty/saving/saved/error/conflict status; never silently discard dirty edits when changing images. |
| P0-11 | Stop or recreate backend while the frontend and an already loaded image remain open: continue annotation and export locally. Failed save retains draft and shows retryable failure. After recovery, explicitly retry save and reopen the saved data. No browser reload is required. Stale revision rejects overwrite; in-flight save never marks newer edits as saved. |
| P0-12 | Desktop UI has accessible labeled toolbar buttons, image chooser/list, main canvas, collapsible tree, name field, save/export/undo/redo controls and status. Required keyboard shortcuts function outside editable inputs: V Select, R Rectangle, C Circle, P Polygon, H Pan, Space temporary pan, Escape cancel/deselect, Enter finish polygon, Delete/Backspace delete selection, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y redo, Ctrl/Cmd+S save. Group/ungroup buttons required; shortcuts optional. |
| P0-13 | Fresh Compose launch works on loopback; static frontend responds during backend outage and backend recreation; database volume survives recreation. Required automated and manual evidence passes, with known limitations stated. |

## Editor layout and interaction rules

One screen: compact top toolbar (open image, image list, Save, Export, Undo, Redo); narrow tool strip; central canvas; side tree and simple name field; status row (zoom, active tool, selection, save state). Use standard CSS and native controls; no elaborate design system. Buttons are labeled or have accessible names and tooltips; do not encode state by color alone. Canvas hit testing selects the topmost visible shape; tree allows access to covered shapes. Selected single shape may move; P0 multi-selection is for grouping, deletion and tree operations, not batch geometry transforms. Group nodes are semantic containers, not render nodes; selecting a group does not move/resize its descendants. Preserve the active image while background APIs fail. No keyboard shortcut intercepts text editing, and destructive group deletion requires confirmation. Before changing image or reloading a dirty document, offer explicit discard or cancel (browser navigation uses the native unsaved-changes warning where supported). Save first is available through the normal Save control.

## Scope boundaries

P0 supports only JPEG and PNG still images with normal EXIF orientation, up to 20 MiB, 8,192 pixels per side and 24 megapixels, and up to 500 document nodes. Nontrivial EXIF orientation, animation and other formats are explicitly rejected to keep the pixel coordinate frame unambiguous. Export contains annotation document + image ID/dimensions, not image bytes; native JSON import is not in P0. The original source image and database remain necessary to reopen exported geometry with the original pixels. Current active edits live in memory only; browser crash/reload/close before save can lose them. Warn, and offer export; no offline queue or automatic sync. Uploading or switching to an uncached image requires the backend. The UI supports only one active editor/document; concurrent writes are detected by revision checks, not merged.

## Optional P1 and future scope

After P0 is complete and verified, a separately authorized small PR may add dragging existing polygon vertices (no add/delete vertices). Everything else is deferred: ellipse/rotated/freehand/point/mask tools, rotation, arbitrary multi-object/group geometry transforms, drag-drop reparenting, z-order editing, per-object styles, locking, project/task assignment, multiple users, authentication/RBAC, review, collaboration, AI assistance, external formats, JSON import, durable local recovery, large/tiled images, high availability and production hardening. Do not start these in the one-day P0 plan.

## Success demonstration

Using a synthetic still image, draw overlapping rectangle, circle and polygon, name each, create nested groups, hide/show, move/resize, undo/redo, save, reopen, compare original pixel geometry and hierarchy. Stop/recreate backend; continue editing without reload; save must fail clearly while stopped, then retry and reopen after recovery. Show the data persisted. A demo without verification is not release evidence.
