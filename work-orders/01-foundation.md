# WO-01 — Locked scaffold and native document foundation

**Timebox target:** 1 hour (including review); do not suppress failures to meet it.  
**PR branch suggestion:** `feature/01-foundation`.

## Governing instructions and current state

Read `AGENTS.md`, `CLAUDE.md` if applicable, all `docs/` contracts and the schema/example in `contracts/`. The strategic baseline is constitution-only, not a verified checkout. Fetch current `main`, inspect commit, tree, open PR/CI status if accessible; report discrepancies before incompatible work. Work in the approved disposable VM. Follow the constitution's branch, commit, push, PR and no-merge rules. Routine setup is your responsibility inside the VM.

## Goal and scope

Establish a reproducible repository and renderer-independent v1 domain before implementing canvas behavior or persistence. Implement only this foundation:

- Create frontend Vite + React/TypeScript strict, npm lockfile, plain CSS, install verified compatible Konva/React-Konva, Vitest and ESLint. Select maintained compatible versions from official documentation/peer dependencies, record exact pins and licenses; use Node 22.x >=22.12. Provide real starter workspace shell with canvas placeholder/status labeled as scaffold, not fake tools.
- Create backend Python 3.12 FastAPI/Pydantic v2/Pillow/Uvicorn scaffold; lock runtime/dev transitive requirements, pytest/Ruff and httpx test support. A minimal actual API liveness/health scaffold test is allowed, but do not claim DB readiness until WO-04. If `/healthz` exists before persistence, return non-ready or clearly document provisional behavior; WO-04 replaces with required readiness. No storage implementation yet.
- Implement TS `frontend/src/domain/` types, structural and semantic validation per schema and `DATA_MODEL.md` (including finite geometry and hierarchy), pure immutable create/update/delete commands and generic bounded undo/redo history. Commands must produce valid document or explicit failure without mutation. Include pure transform functions for coordinate conversion and expected geometry tests; grouping/visibility operations are WO-03. No renderer imports in domain.
- Set up GitHub Actions for clean installs, frontend lint/typecheck/unit/build and backend lint/actual scaffold tests. Real tests, not placeholder success. Keep CI permissions minimal, pin action versions/SHAs according to project policy. Gitignore and dockerignore planning, no secrets/data tracked. Record exact commands and versions in README; describe only implemented scope.

## Acceptance criteria

- Fresh dependency install, frontend production build and actual test commands work. Backend scaffold imports and real focused test passes; no claim of persistence or readiness.
- The shared JSON fixture validates and independent invalid variants fail: wrong version, geometry outside bounds, malformed IDs, non-finite numeric values, duplicate IDs, invalid polygon, invalid hierarchy/cycle/depth, extra fields, name constraints. Test document immutability and >=50 history steps, redo invalidation and no-op behavior; pure forward/inverse transforms with known expected positions.
- Strict typing, lint, test and build baseline ready for later PRs. All new dependencies recorded and justified; no governance deviations. No rendering-library serialization in domain.

## Non-goals

No actual drawing, tree/group UI, API image upload/persistence, Compose/Nginx, Playwright browser suite, advanced features or public deployment. No ORM, state library, UI component framework, or dependency upgrades unrelated to scaffold. Do not edit constitution to make implementation easier.

## Verification

Run in `frontend/`: `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`. In isolated backend environment: install locked requirements, `python -m ruff check .`, `python -m pytest`. Root: `git diff --check`. Inspect CI if available. Browser and Compose tests are not implemented in this WO; report `OUT_OF_SCOPE`, not pass. Document setup and known gaps.

## Deliverable

One scoped PR (no merge) plus constitution final report, including actual base/commit SHA, PR URL, dependency lockfiles, tests/CI, key files, risks. Recommended next only after human merge: WO-02. Stop on genuine safety/compatibility blocker and report exact evidence.
