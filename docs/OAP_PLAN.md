# One-day OAP implementation plan

## Governance and schedule

Apply minimum viable OAP (manual v1.0.1 §§ III.1–3, IV.1–3, V.1–2 and VII.2). Human owns product/risk/merge/release; strategic model writes work orders, examines evidence and recommends next action; executor operates inside the hardened rebuildable VM. GitHub remote main/PRs/CI/docs are durable project truth. No autonomous release. The eight-hour schedule below is a target for agentic wall-clock work including brief reviews, not a measured productivity claim or promise.

| Order | Work order | Timebox target | Prerequisite | Reviewable result |
|---|---|---:|---|---|
| WO-01 | `work-orders/01-foundation.md` | 1 h | Human approves bootstrap and VM | Locked scaffold, pure v1 model, history, tests, CI baseline |
| WO-02 | `work-orders/02-canvas-editor.md` | 2 h | WO-01 merged | Interactive local synthetic editor, shape creation/movement/resize, zoom, initial E2E |
| WO-03 | `work-orders/03-hierarchy-ux.md` | 1.25 h | WO-02 merged | Names, nested groups, selection, visibility, keyboard/history UX |
| WO-04 | `work-orders/04-persistence.md` | 2 h | WO-03 merged | API/SQLite/image picker/list, explicit save/reopen, error/revision/export, integrated E2E |
| WO-05 | `work-orders/05-deploy-verify.md` | 1.25 h | WO-04 merged | Compose/Nginx, actual outage/recreate evidence, docs |
| V-01 | `work-orders/06-final-verification.md` | 0.5 h | WO-05 merged | Final named-SHA verification, strategic release brief |
| | Total | **8 h** | | |

Timeboxes assume a ready execution VM, repository credentials scoped to branches/PRs, dependencies reachable, rapid human decisions and no major blocker. The sequence is intentionally serial: each work order starts from verified current main. Do not send all prompts to a single execution context or merge them into a broad feature PR. Reset/compact the execution agent per PR. A strategic model may shorten review latency, not skip review. If a PR needs repair, repair narrowly on that branch, re-run tests, re-review; adjust timeboxes and report missing P0 items instead of weakening correctness. V-01 is verification-only; no PR. The user can authorize stopping earlier with an honest partial scope, not relabel an unverified prototype as complete.

## Operational preflight (human boundary only)

Before WO-01, confirm a dedicated rebuildable VM/sandbox appropriate for privileges, known reset/snapshot path, remote repo/branch protection, no production secrets/data or broad host mounts, disposable test data and authorized repo credentials. Executor owns routine tools, Docker/browser/package setup inside this boundary and documents it. No human low-level install/traceback chores unless a deliberate safety boundary blocks execution. No public app exposure. If repository isn't greenfield, inspect existing instructions and report differences before modifying.

## Cycle and decision brief

For each WO: verify remote state → issue only that WO → executor reports branch/SHA/PR/test results → strategic model inspect PR diff, CI, tests and scope when accessible → give human short decision brief → human approves merge or repair/reject/defer. Do not start a dependent WO with unresolved required failure. If evidence inaccessible, explicitly mark not independently verified; request a concise evidence artifact via executor rather than inventing results. Final decision remains human.

```markdown
## Decision brief — WO-XX / PR #...
Recommendation: merge | repair | reject | defer
Goal match: acceptance IDs, implemented vs missing
Evidence: commit / PR / CI; key tests and exact results; file pointers
Risks: scope deviations, failures, skipped/unrun tests, known limitations
Human decision needed: one clear choice
Next: named work order or narrowly scoped repair (after approval)
```

## Time-pressure prioritization

Preserve geometry correctness, valid hierarchy, save/reopen, no-loss-on-temporary-backend-failure and safety first. Drop optional P1 entirely until P0 passes; do not start extra features (including polygon vertex edits, polishing, auth or import/export variants). If behind, report the exact current milestone and remaining P0 gaps at the cutoff. The human can explicitly approve a reduced-scope demo; document the changed claim without erasing the original P0 acceptance matrix. No skipping required tests under deadline pressure. No production claims. Independent cross-model audit is recommended before any sensitive/real-user or production expansion; not a substitute for today's focused strategic review.

## Strategic continuity

Update `docs/HANDOFF.md` at approved milestones with current verified SHA, merged/open PRs, tests, risks, next task and scope decisions. Keep detailed evidence in PR/CI, not huge chat dumps. Each future strategic session re-checks repository truth. Do not write unverified placeholders as fact. The final verification report belongs in review evidence/PR or human-approved handoff; V-01 itself must not edit files.
