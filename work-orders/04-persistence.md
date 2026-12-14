# WO-04 — Minimal backend and end-to-end persistence

**Timebox target:** 2 hours.  
**PR branch suggestion:** `feature/04-persistence`.

## Governing instructions and current state

Read `AGENTS.md`, all product/architecture/data/API/test contracts, schema and fixture. WO-03 must be merged by human. Verify actual current main SHA, existing frontend domain/API interfaces and CI; report deviations before incompatible work. Use only disposable SQLite and synthetic images. Start one branch, no merge.

## Goal and scope

Deliver real upload → annotate → group → save → reopen and failure/conflict behavior. Keep the editor independent from network during drawing.

- Implement two-table SQLite v1 schema/bootstrapping, WAL, foreign keys/busy timeout, per-operation connections/transactions, no destructive reset. Use `sqlite3` and parameterized SQL. Image BLOBs immutable; upload plus empty doc rev 0 atomic. `GET /healthz` becomes actual DB readiness. One Uvicorn worker. Implement all six endpoint rows in `docs/API.md` (health, image list, upload, content, GET/PUT document); use exact methods/paths/response fields and structured errors. No extra endpoints.
- Validate actual image bytes with Pillow: supported still JPEG/PNG, normal EXIF, byte and pixel bounds, decode, sanitize filename. Preserve exact original bytes; check immutable ID idempotent retry, conflicting bytes reject. Enforce JSON body limits and strict Pydantic + semantic geometry/hierarchy/image identity validation. Required custom write header, no permissive CORS, no sensitive logging. Compare-and-swap revision in transaction; only acknowledge after commit; invalid/conflicting write has no effect.
- Frontend relative API client, local file picker uploads, backend image list and open/reopen. Keep existing active document until successful validated load; guard dirty discard/cancel and stale request results. Decode image into browser-local object; retain while open. Use Vite dev proxy `/api/` and `/healthz` to actual local test backend. Remove demo fixture from normal user startup; keep test fixtures synthetic and explicit.
- Explicit Save + Ctrl/Cmd+S; snapshot request, single in flight, newer edits stay dirty, no network on editing. Visible dirty/saving/saved/error/conflict, retry/export on failure, no auto reload or overwrite. Navigation guard when dirty; JSON export current local native doc, works during outage. No import/offline queue. Handle API/network/non-JSON proxy errors and 409 without data loss.
- Add actual API and browser integration tests using real temporary SQLite and synthetic JPEG/PNG. Playwright launches/uses isolated backend + frontend (test-specific DB, no production data); document repeatable `npm run test:e2e`. Ensure prior canvas/tree tests still work against deterministic fixtures, with integrated acceptance using real API rather than a fake save. Test delayed save/dirty and controlled network failure; real container outage deferred to WO-05.

## Acceptance criteria

P0-01/10/11 (client + API aspects)/12 save path. Browser upload, create shapes, named nested groups, save, reload, select saved image, compare IDs/order/geometry/hierarchy/visibility and original hash; export current local JSON; dirty switch cancel/discard. API tests: valid upload/content/list, bad formats/corrupt/animated/orientation/size, header, invalid JSON/version/geometry/hierarchy/mismatched image, duplicate upload idempotency, exact binary hash, stale/concurrent revision writes, invalid save leaves original, reopen real database. Delayed response never marks newer edits saved; network failure keeps draft and history. Tests prove negative paths; no overclaim of real outage yet.

## Non-goals

No auth/users/projects/task assignment, ORM/PostgreSQL/object store, autosave/background retry/IndexedDB, remote image URL, delete API, format conversion/import, collaboration, AI, Docker deployment (WO-05), polygon vertex editing. No weakening domain contract or CI to pass. Do not use real confidential images or production infrastructure.

## Verification

Run all frontend lint/typecheck/unit/build/e2e, backend `python -m ruff check .`, `python -m pytest`, root `git diff --check`, CI if accessible. Cover exact cases in `TEST_STRATEGY.md`; report any missing case explicitly. Add screenshot and exported synthetic JSON or comparison evidence in PR. Document dev setup/lock changes/actual API limitations. Do not describe backend recreation as proven until WO-05.

## Deliverable

One scoped integrated persistence PR, with required constitution report and actual test evidence. Human review/merge before WO-05.
