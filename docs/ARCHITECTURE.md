# Architecture and strategic decisions

## Shape

A single-host modular monolith with an independently served static SPA. The browser owns active editor state; FastAPI is a thin persistence service. No computation service, queues, WebSockets or load balancer. OAP strategic decisions in this file are proposed for human ratification when the constitution is committed.

```mermaid
flowchart TD
  B[Browser: React UI + Konva adapter] --> D[Pure TypeScript document / commands / history]
  B -->|same-origin HTTP /api/v1| N[Nginx: static assets + reverse proxy]
  N --> F[FastAPI / Pydantic validation]
  F --> S[(SQLite: image BLOBs + JSON documents)]
```

Nginx serves the compiled Vite assets to the browser. Image bytes fetched or uploaded/retrieved at open are decoded into a browser-local image object; keep it alive as long as its document is open. The editor must never depend on network interaction during drawing or editing.

## Technology choices and rationale

| Concern | Decision | Rationale / rejected alternative |
|---|---|---|
| UI | React + TypeScript strict, plain CSS | Familiar component model and typed contracts; no full design system or additional state dependency for P0. |
| Graphics | Konva + React-Konva | Canvas shapes, hit testing, drag, Transformer and input events already exist. Avoid writing an SVG/canvas editing engine from scratch. Fabric.js and SVG-based approaches are plausible but not selected; do not spend the day benchmarking libraries. Konva never defines persistence. |
| Build | Vite | Static output can be served independently by Nginx; no SSR/server-side JS. |
| Domain state | Pure TS commands + React reducer | One active document, bounded snapshot history, independent unit tests; no Zustand/Redux needed. |
| HTTP | FastAPI / Pydantic v2 / Uvicorn | Thin typed service, simple validation, multipart upload. Sync `sqlite3` operations use sync route handlers or a threadpool, not blocking an async event loop. |
| Storage | SQLite, standard `sqlite3`; two tables; image bytes as BLOB | One persistent volume and transaction for image + initial document. Small, single-user prototype; no ORM, PostgreSQL or file/object store. Later migration possible behind repository functions, not built now. |
| Image checks | Pillow | Verify decode, format, dimensions, animation and EXIF before storing immutable bytes. |
| Deployment | Nginx + Docker Compose | Independent frontend/static proxy and backend lifecycle. No orchestration cluster or blue-green deployment needed. |
| Verification | Vitest, pytest, Ruff, Playwright, GitHub Actions | Model, API, browser workflow and operational evidence. |

Toolchain baseline: Python 3.12.x, Node 22.x >=22.12, compatible React/React-Konva major versions (prefer React 19 if the verified peer dependencies permit), npm. The execution agent verifies actual supported versions and licenses, pins exact installed dependencies via npm lockfile and Python locked requirements (including transitive packages), and pins container base image versions/digests in WO-01/05. Do not invent current version numbers or use `latest`. No unnecessary dependencies. Record resolved versions and any compatibility reason in README or this file. Reference upstream documentation for API details: [React-Konva](https://konvajs.org/docs/react/index.html), [Transformer](https://konvajs.org/docs/react/Transformer.html), [pointer-relative zoom](https://konvajs.org/docs/sandbox/Zooming_Relative_To_Pointer.html), [Vite build](https://vite.dev/guide/build), [FastAPI uploads](https://fastapi.tiangolo.com/tutorial/request-files/). This is a strategic choice, not a claim that the exact dependency combination has been built or tested.

## Suggested repository structure

```text
AGENTS.md / CLAUDE.md
README.md
contracts/                       # normative document schema + fixture
docs/                            # product, architecture, API, tests, deploy, handoff
work-orders/                     # bounded PR instructions
frontend/
  package.json / package-lock.json
  src/domain/                    # types, validation, immutable commands, history
  src/editor/                    # canvas, transforms, pointer gestures
  src/api/                       # HTTP client, save/open orchestration
  src/components/                # toolbar, tree, status, workspace
  tests/                         # unit / integration
  e2e/                           # Playwright
backend/
  app/                           # routes, validation, storage, settings
  tests/                         # real temporary DB, synthetic images
  requirements*.txt              # locked dependencies
  Dockerfile
deploy/                          # Nginx and frontend Docker build config
compose.yaml
.github/workflows/ci.yml
```

## Frontend boundary

Domain document is plain JSON with structural schema and semantic validation. Domain code must not import Konva, React, DOM or HTTP. Canvas adapter maps image coordinates to a view transform (scale + translation); inverse mapping determines geometry on pointer events. Account for Konva's actual local transforms and logical CSS pixel coordinates, not backing store device pixels. Keep preview state, selection, viewport, collapsed tree, image handle, and saved revision outside the document. Use immutable bounded history (50 undo steps minimum); commit on gesture completion, not every pointer event. Konva Transformer uses node scale internally: normalize rectangle/circle dimensions into model geometry, reset node scale and reject invalid bounds; don't persist transform attributes. Keep polygons in absolute image coordinates and apply drag deltas to each vertex. Group hierarchy is model-only, not Konva nesting. Re-render shapes in stored global order, preserving overlap. A drag must not accidentally trigger drawing or panning; modes are mutually exclusive. Retain draft on network error. No HTTP on editing commands.

## Backend boundary

Pydantic validates typed input; semantic checks enforce contract beyond JSON schema. API calls repository functions using parameterized SQL, transaction per write, no persistent connection shared unsafely across threads. Store image metadata and immutable bytes separately from annotation document rows (same SQLite database). Client requests are revision-checked. No renderer-specific state. `GET /healthz` is readiness, including DB access; API only reachable via same-origin proxy on loopback. Backend starts/restarts independently of frontend. Image bytes and documents must not be logged.

## Trust and evolution

Browser and API are not trusted inputs; reject bad types, bounds, cycles, unsupported versions and uploads. The prototype is single-operator and unauthenticated by design, restricted to loopback/approved access. No external API or network service is needed. A future professional release can replace BLOB storage, move to PostgreSQL, add auth, tasks and recovery without changing image-coordinate semantics or native document identities; no speculative adapter framework required now. Future schema versions require explicit migration and backward-compatibility policy; do not reinterpret existing v1 records.
