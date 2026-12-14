# Image Annotation Platform — P0 prototype

**Status: WO-01 implemented, WO-02 in progress (slices A1–H)** — locked
scaffold and native renderer-independent document foundation (domain model,
validation, commands, bounded history, view transforms, frontend
build/lint/test baseline, backend API scaffold, CI). WO-02 adds a dev-only
fitted fixture canvas (`npm run dev` + `?fixture=1`) with Select, Rectangle,
Circle and Polygon draw tools, Undo/Redo, cursor-relative wheel zoom + Fit
and Pan (tool or held Space). Select hit-tests with Konva's own pointer
target (each committed shape carries its native Konva id); a click on a
shape selects it, a click on the background clears, a new shape selects
itself, and a stale selection is cleared on Undo/Redo — the selection is
transient viewport state and never enters the model history. In Select mode
the single selected rectangle, circle or polygon is movable with a left
button drag (Konva's native drag as the transient preview, disabled while
the Pan tool or held Space is active); on release the shape is translated
once through the domain `moveShape` (one history step) from the authoritative
model — a rejected move (the shape would leave the image) is reverted with a
short status. Shape resize is **not** implemented yet. The rest of canvas
editing (WO-02: resize), grouping/visibility UX (WO-03), persistence (WO-04)
and deployment/verification (WO-05/06) are **not implemented yet**. See
`work-orders/` for scope of each step.

A self-hosted, browser-based vector annotation editor for computer vision
domain experts. P0 is a single-user functional prototype; it is not
production-ready and must not be exposed publicly (loopback only).

## Implemented in WO-01

| Area | What exists |
|---|---|
| `frontend/src/domain/` | Pure TS v1 document types, structural + semantic validation (`validate.ts`), immutable create/move/resize/rename/delete commands (`commands.ts`), bounded past/present/future history (`history.ts`), pure image↔screen view transforms (`transforms.ts`). No renderer imports in `src/domain/` (enforced by ESLint). |
| `frontend/src/` (shell) | Vite + React 19 + TS strict workspace shell with a Konva canvas **placeholder** clearly labeled as scaffold (not a tool). No drawing, selection, persistence or network behavior. |
| `frontend/src/editor/` (WO-02 A1/B1/B2/C1/C2/D) | Dev-only fitted fixture: a synthetic, deterministic 640×480 image (`editor/fixtureImage.ts`, generated in-memory — no fetch/upload) rendered by a React-Konva stage — background image plus committed shapes inside one fitted `Group` (`x/y` = fit offset, `scale` = fit scale) — via domain `fitToView` + `ResizeObserver` (`editor/FixtureCanvas.tsx`). Three tools so far: a Rectangle draw tool (left-button drag, either direction, endpoints clamped to the image, normalized corners; one `createShape` through `BoundedHistory` per completed gesture; Escape cancels; transient preview only), a Circle draw tool beside it (same left-drag path: drag start = image-space center, radial distance to the clamped endpoint = radius, clamped to the nearest image edge and to >= 1 image pixel, otherwise rejected; committed circles render in the shared document order with rectangles) and a Pan tool (left-button drag shifts the view offset by the stage-local pointer delta; the scale is untouched). Holding Space while any tool is active temporarily switches to Pan (cleared on keyup and on window blur), suppressing Rectangle creation while panning. Undo/Redo buttons bound to the same `BoundedHistory` line (disabled while `canUndo`/`canRedo` are false; no keyboard shortcuts yet) and a Fit button that restores `fitToView` over the wrapper's live dimensions. Cursor-relative wheel zoom over the canvas uses domain `zoomAtPoint` (the image point under the cursor stays fixed), is bounded to 25%–800% of the fit scale, and never scrolls the page; the current zoom % is shown in the fixture status line (100% = fitted view). The view transform is transient viewport state — it never enters the model history, so zoom/Fit/pan leave the document untouched. Committed rectangles render in document order with translucent fill + outline. Shown only in DEV builds with `?fixture=1`; normal app render path unchanged. |
| `frontend/e2e/` (WO-02 A2/B1/B2/C1/C2/D/G/H/I) | Playwright Chromium tests (`npm run test:e2e`, config `playwright.config.ts`) against the real DEV `?fixture=1` route: (A2) the fitted stage fills the fixture wrapper and samples one opaque image pixel and one transparent letterbox pixel with independent expected coordinates before and after a viewport resize; (B1) a real pointer reverse drag commits exactly one rectangle whose geometry matches independently computed image coordinates within 1 image px (name/id/bounds checked via the hidden read-only fixture model output), and Escape plus a zero-area in-image click leave the document untouched; (B2) two drawn rectangles, Undo (only the first remains), Redo (the exact document restored), then Undo + new draw (redo tail cleared, Redo disabled) — all observed through the same dev-only model output; (C1) one off-center `page.mouse.wheel` step keeps the same image point under the cursor (independent `(cursor-offset)/scale` before/after) with a stable stripe-center pixel check, and Fit restores the initial fitted view — the document stays byte-identical, observed through the dev-only model + viewport outputs; (C2) two independent Pan-tool drags shift only the view offset by the stage-local pointer delta (scale unchanged, document byte-identical), a held-Space drag with the Rectangle tool active pans (no rectangle created), and after releasing Space a Rectangle drag commits exactly one rectangle — all observed through the dev-only viewport + model outputs; (D) a real pointer drag with the Circle tool commits exactly one circle whose center and radius match independently computed image coordinates within 1 image px (name/id/bounds checked), and Escape cancels a second draft leaving the document byte-identical; (G) a real pointer drag of the single selected rectangle, circle and polygon at a non-1 zoom commits each with the expected image-space translation (delta / scale, within 1 image px) and adds one Undo entry per move, and a rejected move (shape would leave the image) leaves the document byte-identical with a short status; (H) a real drag of the ACTUAL Konva Transformer bottom-right handle of the single selected rectangle at a non-1 zoom commits exactly one bounded `updateShapeGeometry` whose four native values (x, y, width, height — each expected value computed independently from the handle drag delta / current scale) match within 1 image pixel, adds exactly one undo entry (one Undo restores the pre-resize document byte-identical, one Redo restores the resized geometry), and an invalid resize (handle dragged past the image edge) never changes the model — byte-identical document plus a short status, with the next gesture still working from the restored geometry (the transient Konva scale is reset after every completed or rejected attempt); (I) a real diagonal (equal-axis) drag of the ACTUAL Konva Transformer southeast handle of the single selected circle commits exactly one bounded `updateShapeGeometry` normalized to one native {cx, cy, radius} update (cx/cy from the node's local x/y, radius from the model radius times the uniform local scale) whose expected center and radius are computed independently from the fixed corner and the handle drag (within 1 image pixel), the circle remains circular (single radius, fully inside the image), and one Undo restores the pre-resize document byte-identical in a single history step. |
| `backend/` | FastAPI scaffold with a provisional `GET /healthz` that returns **503 not_ready** (persistence is WO-04; it does not claim readiness). No storage code, no image/document endpoints. |
| `frontend/tests/`, `backend/tests/` | 128 Vitest tests (115 domain: fixture + invalid variants, immutability, ≥50-step history, no-op/redo behavior, transforms; 6 rectangle + 7 circle drag→geometry mapping cases) and 3 real backend scaffold tests (ASGI test client). The domain *fixture* tests validate the JSON document fixture and domain invariants; they do **not** test the generated canvas image (`src/editor/fixtureImage.ts`) — that is covered by the WO-02 A2 Playwright Chromium smoke test. |
| CI | `.github/workflows/ci.yml`: clean `npm ci` + lint + typecheck + test + build (Node 22.24.0) and locked pip install + `ruff` + `pytest` (Python 3.12). SHA-pinned actions, `contents: read` only. |
| Locks | `frontend/package-lock.json` (npm, exact resolved versions) and `backend/requirements.lock.txt` (full transitive freeze) + pinned direct `requirements*.txt`. |

## Repository layout

```
AGENTS.md / CLAUDE.md        OAP governance (read these first)
contracts/                   normative v1 schema + shared fixture
docs/                        product / architecture / data / API / tests / deploy / handoff
work-orders/                 bounded PR instructions (WO-01 … WO-06)
frontend/
  src/domain/                pure model, validation, commands, history, transforms
  src/editor/                Konva adapter (WO-01 placeholder; WO-02 A1 fitted dev fixture)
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
npm run test      # vitest run (128 tests, node environment)
npm run build     # tsc --noEmit && vite build -> dist/
npm run dev       # dev server, bound to 127.0.0.1 only
npm run test:e2e  # Playwright Chromium tests (WO-02 A2 smoke + B1 rectangle tool + B2 undo/redo + C1 zoom/fit + C2 pan + D circle tool + G select-move + H rectangle resize + I circle resize)

# Fixture launch (dev + ?fixture=1 only; production builds are unchanged):
npm run dev       # then open http://127.0.0.1:5173/?fixture=1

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

- Polygon resize and keyboard shortcuts — later WO-02 slices (the dev fixture Select, Rectangle, Circle and Polygon tools are WO-02 F/B1/D/E; pan is C2; single selected-shape move is WO-02 G; single selected-RECTANGLE resize with one Konva Transformer — no rotation/flips — is WO-02 H; single selected-CIRCLE resize on the same Transformer with keepRatio and corner-only anchors — uniform scale, one native {cx, cy, radius} update — is WO-02 I)
- Compose/Nginx deployment, outages, volume survival — WO-05
- Image upload, document persistence, real `/healthz` readiness — WO-04

## CI

Pushing opens `.github/workflows/ci.yml`: two jobs (`frontend`, `backend`)
as listed above. Actions are pinned by tag + SHA; the workflow requests
`contents: read` only. Browser and Compose checks are intentionally
`OUT_OF_SCOPE` in WO-01 and are not present here.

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
