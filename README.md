# Image Annotation Platform — P0 prototype

**Status: constitution and implementation plan only. No application code, running service, test results or release have been verified or supplied in this package.**

A self-hosted, browser-based vector annotation editor for computer vision domain experts. P0 targets a complete, single-user annotation workflow in one OAP working day. It is not production-ready and must not be exposed publicly.

## Repository bootstrap

Place the contents of this package at the repository root. The human lead reviews and approves the baseline, commits it to the initial protected `main`, and authorizes WO-01 in the approved disposable execution VM. The execution agent reads `AGENTS.md` first and implements only the assigned work order. If a repository already contains code or conflicting instructions, inspect and reconcile before implementation; do not overwrite existing work.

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
| `docs/HANDOFF.md` | Starting state / strategic continuity |
| `work-orders/` | Five implementation PRs and final verification-only run |

## Planned setup

The intended deployment is `docker compose up -d --build` after the implementation exists. Development and verification commands will be established by the relevant PRs and documented here; the constitution package is not itself executable. Default binding will be `127.0.0.1:8080`, with the backend internal to Compose. No application authentication exists in P0; access is controlled outside the application. Do not use real confidential images or public exposure.
