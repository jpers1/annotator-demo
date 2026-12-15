# Image Annotation Platform — P0 prototype

**Status: WO-01 implemented, WO-02 in progress (slices A1–J: complete
canvas editor, open draft PR, not merged)** — locked scaffold and native
renderer-independent document foundation (domain model, validation,
commands, bounded history, view transforms, frontend build/lint/test
baseline, backend API scaffold, CI). WO-02 adds a dev-only fitted fixture
editor (`npm run dev` + `?fixture=1`) on the synthetic 640×480 image with
Select, Rectangle, Circle and Polygon draw tools, Undo/Redo,
cursor-relative wheel zoom + Fit, and Pan (tool or held Space). Select
hit-tests with Konva's own pointer target (each committed shape carries its
native Konva id): a click on a shape selects it, a click on the background
clears, a new shape selects itself, and a stale selection is cleared on
Undo/Redo — the selection is transient viewport state and never enters the
model history. In Select mode the single selected shape is movable with a
left-button drag (Konva's native drag as the transient preview, disabled
while the Pan tool or held Space is active); on release the shape is
translated once through the domain `moveShape` (one history step) from the
authoritative model — a rejected move (the shape would leave the image) is
reverted with a short status. The single selected rectangle and circle also
resize through one Konva Transformer (no rotation or flips; the circle stays
circular via `keepRatio` and corner-only anchors); on release the committed
geometry is one bounded `updateShapeGeometry` (one history step), and an
out-of-bounds result is never committed. View operations (zoom/pan/fit/
selection) never touch the model; every committed gesture is one history
step; drawing, selection and editing make no network calls. Grouping/
visibility UX (WO-03), persistence (WO-04) and deployment/verification
(WO-05/06) are **not implemented yet**. See `work-orders/` for scope of each
step.

A self-hosted, browser-based vector annotation editor for computer vision
domain experts. P0 is a single-user functional prototype; it is not
production-ready and must not be exposed publicly (loopback only).

## Implemented in WO-01

| Area | What exists |
|---|---|
| `frontend/src/domain/` | Pure TS v1 document types, structural + semantic validation (`validate.ts`), immutable create/move/resize/rename/delete commands (`commands.ts`), bounded past/present/future history (`history.ts`), pure image↔screen view transforms (`transforms.ts`). No renderer imports in `src/domain/` (enforced by ESLint). |
| `frontend/src/` (shell) | Vite + React 19 + TS strict workspace shell with a Konva canvas **placeholder** clearly labeled as scaffold (not a tool). No drawing, selection, persistence or network behavior. |
| `frontend/src/editor/` (WO-02 A1–J) | Dev-only fitted fixture editor (slices A1, B1–B2, C1–C2, D–J): a synthetic, deterministic 640×480 image (`editor/fixtureImage.ts`, generated in-memory — no fetch/upload) rendered by a React-Konva stage — background image plus committed shapes inside one fitted `Group` (`x/y` = fit offset, `scale` = fit scale) — via domain `fitToView` + `ResizeObserver` (`editor/FixtureCanvas.tsx`). Tools: Select (default; Konva topmost hit, transient highlight, background clear), Rectangle (left-drag either direction, endpoints clamped, corners normalized), Circle (left-drag: start = center, radius to the clamped endpoint, stays within the image), Polygon (sequential clicks, Enter or Finish commits; no repeated closing point; Escape cancels), Pan (left-drag shifts only the view offset; held Space from any tool), plus Fit, Undo and Redo (bound to the same `BoundedHistory` line; disabled while `canUndo`/`canRedo` are false; no keyboard shortcuts). Cursor-relative wheel zoom uses domain `zoomAtPoint` (the image point under the cursor stays fixed), bounded to 25%–800% of the fit scale; the zoom % is shown in the fixture status line (100% = fitted view). In Select mode the single selected shape drags (Konva native `draggable`; the domain `moveShape` commits once on release), and the single selected rectangle/circle resizes through one Konva Transformer (no rotation/flips; circle `keepRatio` + corner-only anchors) committing one bounded `updateShapeGeometry` on `transformend`. The view transform is transient viewport state — it never enters the model history, so zoom/pan/fit/selection leave the document byte-identical. Committed shapes render in document order with translucent fills + outlines; a rejected edit is reverted with a short status. Shown only in DEV builds with `?fixture=1`; the normal app render path is unchanged. |
| `frontend/e2e/` (WO-02 A2–J) | Playwright Chromium suite (`npm run test:e2e`, config `playwright.config.ts`): one spec per WO-02 slice against the real DEV `?fixture=1` route — fitted-fixture smoke; Rectangle / Circle / Polygon drawing (real pointer gestures, geometry within 1 image px of independently computed coordinates, invalid input leaves the document byte-identical); Undo/Redo; wheel zoom + Fit and Pan (document byte-identical, independent pixel/offset checks); Select (topmost hit, background clear); Select-move and rectangle/circle resize (one history step each, rejected edits byte-identical). Every model assertion reads the hidden, DEV-gated read-only fixture outputs — no app globals. |
| `backend/` | FastAPI scaffold with a provisional `GET /healthz` that returns **503 not_ready** (persistence is WO-04; it does not claim readiness). No storage code, no image/document endpoints. |
| `frontend/tests/`, `backend/tests/` | Frontend Vitest unit tests across `frontend/tests/` (domain: fixture + invalid variants, immutability, bounded history, no-op/redo behavior, transforms; editor: rectangle/circle/polygon drag→geometry mapping) and real backend scaffold tests (ASGI test client). Test counts are reported in the per-run verification evidence, not pinned here. The domain *fixture* tests validate the JSON document fixture and domain invariants; they do **not** test the generated canvas image (`src/editor/fixtureImage.ts`) — that is covered by the WO-02 A2 Playwright Chromium smoke test. |
| CI | `.github/workflows/ci.yml`: `frontend` job (clean `npm ci` + lint + typecheck + unit tests + build, then locked Playwright Chromium install + `npm run test:e2e`, Node 22.24.0) and `backend` job (locked pip install + `ruff` + `pytest`, Python 3.12). SHA-pinned actions, `contents: read` only. |
| Locks | `frontend/package-lock.json` (npm, exact resolved versions) and `backend/requirements.lock.txt` (full transitive freeze) + pinned direct `requirements*.txt`. |

## Repository layout

```
AGENTS.md / CLAUDE.md        OAP governance (read these first)
contracts/                   normative v1 schema + shared fixture
docs/                        product / architecture / data / API / tests / deploy / handoff
work-orders/                 bounded PR instructions (WO-01 … WO-06)
frontend/
  src/domain/                pure model, validation, commands, history, transforms
  src/editor/                Konva adapter (WO-01 placeholder; WO-02 fitted dev fixture editor, slices A1–J)
  tests/domain/              Vitest unit tests
backend/
  app/                       FastAPI app (scaffold)
  tests/                     pytest tests
  requirements*.txt          pinned direct deps; requirements.lock.txt = full transitive lock
.github/workflows/ci.yml     CI
```

## Toolchain (verified, pinned)

- **Node** 22.24.0 (requirement: 22.x ≥ 22.12), npm 10.9.9
- **Python** 3.12 (venv `backend/.venv`, pip 26.3.1); lock generated on CPython 3.12 / Linux x86_64
- Frontend (resolved via `frontend/package-lock.json`): react/react-dom 19.3.1,
  react-konva 19.3.2, konva 10.14.0, vite 8.4.3, @vitejs/plugin-react 6.3.1,
  typescript 5.9.3 (5.x line: the pinned typescript-eslint 8.75.0 supports
  `<6.1.0`), vitest 5.1.2, eslint 10.17.0, @eslint/js 10.0.1,
  typescript-eslint 8.75.0, eslint-plugin-react-hooks 7.1.1,
  @types/react 19.3.3, @types/react-dom 19.3.0, @types/node 22.20.8, globals 17.15.0,
  @playwright/test 1.66.0 (exactly pinned; its transitive `playwright` browser engine is not a direct dep).
- Backend (pinned in `backend/requirements.txt` / `requirements-dev.txt`):
  fastapi 0.168.0, pydantic 2.14.4, pillow 13.0.0, uvicorn 0.56.0,
  httpx 0.29.0, pytest 9.2.0, ruff 0.17.7
- Compatibility was verified against upstream peer/engine metadata before
  pinning (react-konva 19.3.2 peers: react ^19.3, konva ^10; vitest 5.1.2
  peers: vite ^8, node ≥22.12; typescript-eslint 8.75.0 peers: eslint ^10,
  typescript <6.1.0).

## Setup and stable commands

### Frontend (`frontend/`)

```sh
npm ci            # clean install from package-lock.json
npm run lint      # ESLint (flat config, typescript-eslint + react-hooks)
npm run typecheck # tsc --noEmit (strict)
npm run test      # vitest run (node environment)
npm run build     # tsc --noEmit && vite build -> dist/
npm run dev       # dev server, bound to 127.0.0.1 only
npm run test:e2e  # Playwright Chromium e2e suite (one spec per WO-02 slice A2–J, see the e2e table above)

# Fixture launch (dev + ?fixture=1 only; production builds are unchanged):
npm run dev       # then open http://127.0.0.1:5173/?fixture=1

# Fixture editor (the current WO-02 canvas editor): in the opened fixture
# the toolbar selects a mode — Select (default), Rectangle, Polygon,
# Circle, Pan — with Finish (polygon), Undo, Redo and Fit. Rectangle and
# Circle commit on a left-button drag; Polygon on sequential clicks
# (Enter or Finish; Escape cancels); Select clicks select the topmost
# shape and drag moves it; the single selected rectangle or circle
# resizes via the Konva Transformer handles. Wheel zooms at the cursor
# (100% = fitted view); Fit restores the fitted view; holding Space pans
# from any tool. All drawing/selection/editing is local: no persistence,
# no network calls (WO-04).

# Playwright browser install (run once in the execution VM):
npx playwright install chromium            # browser binary
npx playwright install-deps chromium       # system libs (requires sudo/root)
# If sudo is unavailable, install the three missing libs (libnspr4, libnss3,
# libasound2t64) into a user dir and export LD_LIBRARY_PATH to its
# usr/lib/x86_64-linux-gnu for the Chromium run (VM-specific, not in repo config).
```

### Backend (`backend/`)

```sh
python3 -m venv .venv                      # (or your managed venv)
.venv/bin/pip install -r requirements.lock.txt
.venv/bin/python -m ruff check .           # lint
.venv/bin/python -m pytest                 # 3 real scaffold tests
```

Run pytest from `backend/` (documented command: `python -m pytest`, which puts
`app/` on the import path).

- Polygon resize and keyboard shortcuts — out of WO-02 scope
- Compose/Nginx deployment, outages, volume survival — WO-05
- Image upload, document persistence, real `/healthz` readiness — WO-04

## CI

`.github/workflows/ci.yml` runs on pushes to `main` and on every pull
request (any branch): a `frontend` job (clean `npm ci`, lint, typecheck,
unit tests, production build, then locked Playwright Chromium install +
`npm run test:e2e` against a loopback dev server) and a `backend` job
(locked pip install, ruff, pytest). Actions are pinned by tag + SHA; the
workflow requests `contents: read` only. Compose/Nginx checks remain out of
scope (WO-05).

## Safety

No application authentication (by design, P0). Development servers bind to
loopback only. No secrets, real images or data are tracked; tests use the
synthetic fixture in `contracts/examples/`. The prototype must not be exposed
publicly or on an unrestricted network.

## Constitution documents

| Document | Purpose |
|---|---|
| `AGENTS.md`, `CLAUDE.md` | OAP governance for execution agents |
| `docs/PRODUCT.md` | Binding P0 scope and acceptance IDs |
| `docs/ARCHITECTURE.md` | Stack, module boundaries and rationale |
| `docs/DATA_MODEL.md` | Model, hierarchy and persistence invariants |
| `contracts/annotation-document.v1.schema.json` | Structural native JSON contract |
| `contracts/examples/document-v1.json` | Shared synthetic document fixture |
| `docs/API.md` | HTTP and persistence contract |
| `docs/TEST_STRATEGY.md` | Verification and release gates |
| `docs/DEPLOYMENT.md` | Independent deployment and safety contract |
| `docs/OAP_PLAN.md` | One-day sequence, review protocol, stop rules |
| `docs/HANDOFF.md` | Verified current state / strategic continuity |
| `work-orders/` | Bounded PR instructions (WO-01 … WO-06) |
