# Strategic handoff — initial baseline

**State at preparation:** governance package prepared from human's product description, decision to target a basic functional prototype within one OAP working day, and the OAP manual v1.0.1. No GitHub repository URL/commit/PR or execution VM was provided or inspected; no application code built and no application tests run. This file is a snapshot, not remote project truth.

## Current truth to verify

- Repository: not yet identified in strategic conversation. Human will place package in repository root and approve baseline.
- Main SHA / open PRs / CI: unknown; verify live before WO-01.
- Execution VM / credentials / preflight: not verified. Human confirms boundary; executor handles routine setup within it.
- Implemented: constitution, product, architecture, data/API/test/deploy contracts, native JSON schema and synthetic fixture, planned work orders only.
- Missing: all software, tests/CI execution, Compose, evidence, approval.

## Mission and decisions

A browser-native, self-hosted, vector image annotator for domain experts. P0 is a single-user controlled prototype: JPEG/PNG, rectangle/circle/polygon, zoom/pan, selection/editing, names, nested groups, visibility, undo/redo, save/reopen and JSON export, in-memory continuity during backend restart. React/TS/Vite/Konva, FastAPI/Pydantic/Pillow/sqlite3, Nginx/Compose. SQLite image BLOBs + JSON; native coordinates and stable IDs, hierarchy independent of render order. No application authentication or public exposure. No durable offline recovery, group transforms or production claims.

## Next

After human approval and preflight, issue `work-orders/01-foundation.md` against verified current main. Run five bounded implementation PRs in sequence, then V-01 verification-only. Stop/repair if evidence fails. Timebox target 8 hours, not guaranteed. Do not add P1 before P0 gates pass. Human merge and release authority remains intact.

## Update template

- Verified main SHA/date:
- Merged PRs / open PRs / CI links:
- Acceptance IDs implemented and evidenced:
- Missing/failed/skipped/blocked evidence:
- Approved deviations and risks:
- Next recommended work order and prerequisites:
- Explicitly not next:
