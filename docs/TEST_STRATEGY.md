# Verification strategy — P0

The OAP principle is evidence, not implementation claims. Tests must protect behavior and important failure paths. This document describes required future tests; no tests have run yet. Use synthetic fixtures only. Do not waive P0 gates to meet the one-day target.

## Layers and commands

| Layer | Tool | Required coverage |
|---|---|---|
| Domain | Vitest | Pure document validation, transforms, immutable command history, grouping, visibility, ordering, dirty baseline |
| API/storage | pytest + FastAPI test client/httpx | Real temporary SQLite, actual JPEG/PNG fixtures, upload validation, round trip, conflict and restart |
| Browser | Playwright Chromium (real browser) | Pointer gestures, shortcuts, tree, image selection and actual integrated save/reopen |
| Operations | Docker Compose + browser + HTTP checks | Independent Nginx/backend lifecycle, real backend stop and recreate, persistent volume |
| Static | TypeScript, ESLint, Ruff | Strict frontend types, production build, lint, dependency locks and scoped diffs |

WO-01 establishes frontend scripts `npm run lint`, `npm run typecheck`, `npm run test` (non-watch), `npm run build`, and backend environment/requirements with `python -m pytest`, `python -m ruff check .`. WO-02 establishes `npm run test:e2e` using Playwright and documents synthetic-fixture startup. Execute `npm ci` in clean frontend and install from locked Python requirements in isolated environment. WO-04 adds integrated browser checks; WO-05 provides reproducible Compose and outage tests. Required test scripts cannot be no-op placeholders. If a not-yet-assigned suite is absent, label it not implemented rather than passed.

## Acceptance coverage matrix

| Product ID | Required evidence |
|---|---|
| P0-01 | API actual PNG/JPEG upload; list metadata only; bytes hash identical; initial empty document; malformed/unsupported/oversized image rejected; browser local picker + saved image list. |
| P0-02 | Unit forward/inverse transform at independent known coordinates, zoom around cursor; browser wheel/pan/fit and resize, compare stored geometry before/after. |
| P0-03 | Browser pointer drag rectangle both directions, circle from center, polygon 3+ clicks + Enter/Finish; Escape leaves no node; invalid/out-of-bounds case does not persist; independent expected pixel coordinates. |
| P0-04 | Browser overlapping shapes, topmost hit, tree access to lower shape, Shift-click, background clear; screenshot of selection states. |
| P0-05 | Browser rename shape/group via name field; duplicate names distinct IDs; selected name displayed; text rendered safely. |
| P0-06 | Browser move each shape (polygon all vertices same delta), resize rectangle and circle (radius only), delete; pure geometry boundary tests; one history step per gesture. |
| P0-07 | Domain group/ungroup nested groups with stable geometry/order; reject cycles/shape parents/mixed parents/depth; browser nested tree, collapse/expand, group/ungroup, confirm/cancel subtree deletion. |
| P0-08 | Domain effective visibility inherits ancestor flags; browser hide/reveal nested group and cannot hit hidden shape; own visibility unchanged. |
| P0-09 | Domain history for all edit types, no-op/preview does not add entry, >=50 steps, redo invalidation; browser undo/redo after drawing and grouping. |
| P0-10 | API full document round trip and validation; browser save, reload, reopen compare content/IDs/order and names, export parse equal local doc; dirty navigation cancel/discard. |
| P0-11 | API two writers same revision: one update succeeds, second conflicts without mutation; client test delayed save with newer edit remains dirty; browser simulated network failure test + actual Compose backend outage/recreate check with active document and retry. |
| P0-12 | Browser shortcuts, accessible labels for controls, inputs retain editing keys, smoke screenshot at 1280×800 desktop; group deletion confirmation. |
| P0-13 | Fresh Compose launch with loopback only; static page remains served during backend stop; recreate backend container without recreating Nginx or deleting volume; verify health and same image bytes/document after recovery; CI green at named commit. |

## Mandatory negative and boundary cases

**Model:** finite coordinates; exact image dimensions; UUID/duplicate IDs; invalid/extra keys; blank names; radius/size too small; out-of-bounds geometry; invalid polygon vertex count, duplicate vertex and zero area; max nodes/vertices/group depth; unknown schema version; self-parent/cycle/dangling/shape parent; preserve order and geometry under reparenting; hidden ancestors; no mutated history snapshots. Shared synthetic fixture from `contracts/examples/document-v1.json` is valid for both TS and backend validation; generate invalid variants in tests.

**API:** missing image, invalid ID, write header absent, malformed JSON, unknown schema, image/document mismatch, malformed bytes and unsupported decoded format, non-normal EXIF, animation, byte/pixel limits, duplicate upload same ID same bytes preserves doc and revision, same ID different bytes conflict, exact binary content, transactional creation (invalid input leaves neither image nor document), invalid save leaves old document intact, revision conflict, concurrent revision update, restart with same file. Use actual SQLite temp directory and independent connection/reopen. Verify safe status and no raw payload in validation errors/logs. No external calls. Tests must not require production secrets or databases.

**Browser:** actual pointer inputs at known transform; avoid implementation-internal state manipulation for acceptance tests. It is acceptable to read exported JSON or HTTP GET to verify expected model. Draw on the synthetic image using independent expected positions; compare values with tolerance <=1e-6 for exact pure math, reasonable image-pixel tolerance <=1 px for browser pointer rounding. Verify move/resize doesn't accidentally create a shape. Delayed/failed save uses controlled test response; real outage is separate. Keyboard shortcuts do not intercept typing/undo inside name field. Dirty state across image switch/reload guard; native browser beforeunload behavior is browser-dependent and must be documented. At minimum include the end-to-end create/group/save/reopen path and error path in CI. Operational smoke requires real containers.

## Final acceptance and release gates

Before recommending P0-complete:

1. Verify current remote main SHA, open PRs, CI and clean checkout. All P0-01–13 evidence exists at that SHA or is rerun against it. Required frontend lint/typecheck/unit/build, backend lint/API tests and browser E2E pass. Record exact commands, counts and CI links.
2. Start the stack in the approved test VM with fresh disposable data, upload a synthetic image, complete the P0 success demonstration. Record screenshot(s), exported document or hash/geometry comparison, and server/container/health evidence. Run real stop/recreate outage test in `DEPLOYMENT.md`; do not substitute a mocked API. Verify data volume survives, no direct backend port exposure, no unintended public binding.
3. Check `git diff --check`, dependency lockfiles, changed files, tracked-file secret/data hygiene, no sensitive logs, docs aligned with scope and deployment commands. Any dependency scan findings and limitations are reported; no claim of penetration testing or production security certification.
4. Review acceptance matrix and outstanding risks. Required failed/skipped/not-run/blocked checks prevent unqualified P0 completion. If time expires, classify partial prototype with exact missing evidence; do not lower the threshold or hide validation debt.
5. Strategic model issues brief: recommendation (release P0 for controlled demo / repair / incomplete), goal match, evidence links/SHA, gaps, risks and next decision. Human lead authorizes any release and use of real data separately.

## Report vocabulary

`PASS`, `FAIL`, `SKIP`, `NOT_RUN`, `BLOCKED`, `OUT_OF_SCOPE` are distinct. A passing unit test is not a browser proof; screenshot is not persistence proof. In review, cite test file/name and command or CI job, not just counts. If independent inspection unavailable, label executor-reported evidence unverified. Archive concise evidence in PR or verification report, not large raw logs or image datasets.
