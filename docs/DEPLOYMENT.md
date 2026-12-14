# Deployment and operational continuity

## Supported environment

One Linux server with Docker Engine and Compose plugin; development runs in a human-approved isolated/rebuildable VM. All commands here are target commands for the implementation, not evidence that they have been run. No production service or access is authorized by this constitution. P0 is a restricted single-operator prototype with no application authentication.

## Compose design

- `web` service: Nginx with Vite build artifacts copied from a pinned multi-stage Node build. Publish only `127.0.0.1:8080:80` by default (configurable loopback port if documented). Nginx serves `/` and static files independently of backend health. No API content via SPA fallback; `/api/` and `/healthz` proxy to `backend:8000` on private Compose network. No direct backend host port.
- `backend` service: pinned Python 3.12 image, locked Python dependencies, Uvicorn one worker; runs non-root where practical with correct writable `/data` permissions; health check `/healthz`; named volume `annotation-data` mounted at `/data`. DB path configurable via `DATA_DIR`. Backend may be unavailable when Nginx starts; web must not require it to be healthy to serve static files.
- Preserve DNS resolution after backend container recreation: use runtime DNS resolution compatible with the selected Nginx version and Docker's internal DNS (e.g. variable proxy target with resolver `127.0.0.11` and short cache, preserving full URI), or verified equivalent. Do not assume a cached startup IP is valid after recreate. Test the actual selected config. No public backend port. `client_max_body_size 21m`; configure API proxy timeouts and useful error behavior; frontend handles 502/503/504 and non-JSON responses without losing state. Serve `index.html` with revalidation, hashed static assets with appropriate cache; API `no-store`.
- Pin base image versions/digests and dependency locks, no `latest`; do not log payloads. Docker build context excludes `.git`, secrets, local databases, `node_modules`, environment files and image datasets. Use minimal permissions and no privileged containers or host Docker socket mounts inside application services.

## Intended commands (after WO-05)

```bash
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:8080/
curl -fsS http://127.0.0.1:8080/healthz
# Backend-only deployment; web container remains untouched.
docker compose up -d --build --no-deps backend
# Inspect bounded logs, never dump database or request payloads.
docker compose logs --tail=80 backend
```

On a remote server an authorized user may use an SSH local port forward to server loopback (for example `ssh -L 8080:127.0.0.1:8080 user@server`, placeholders). Access beyond loopback requires a human-approved protected access path with appropriate authentication and TLS; no unauthenticated public/LAN exposure. Do not claim network restriction is multiuser authorization. No sensitive datasets until the human explicitly accepts security/privacy posture.

## Real backend outage and recreation acceptance procedure

Run in the disposable test environment using synthetic image. Record commit, Compose project, service IDs, image hash/revision before/after and screenshots or browser evidence; avoid raw sensitive payloads.

1. Start clean stack; open browser, upload image, draw one region, Save and record document revision. Record `docker compose ps -q web` and `docker compose ps -q backend`.
2. `docker compose stop backend`. Check `/` still returns 200 via Nginx; `/healthz` or API fails as expected (not reported as healthy). In the original browser tab with the same decoded image, draw another region, rename/group if useful, export JSON, attempt Save. Verify visible failure and intact dirty state; no reload or image disappearance.
3. `docker compose up -d --no-deps --force-recreate backend`. Confirm a new backend container, same web container ID, readiness restored through proxy. Allow a bounded DNS/health retry period (e.g. up to 30 seconds; report actual result). Do not restart web to hide DNS failure.
4. In original tab, click Save again; verify acknowledgement and saved revision. Reload/reopen after save, verify all committed geometry/hierarchy and image hash. Verify original saved first region persisted across recreation and second region was not lost. Record test evidence.
5. Optional additional negative test: two browser sessions load same revision; first saves; second must get conflict with local draft retained. Do not overwrite or use automatic merge. API integration conflict test is mandatory regardless.

This proves continuation of an already loaded editor session, **not zero downtime for API requests or durable offline editing**. New image uploads, unopened image fetches, and saves are unavailable during outage. Refresh/close/crash can lose unsaved in-memory edits. Frontend releases may require a browser reload; do not force reload active editing tabs. Preserve API v1 compatibility while old clients may be open.

## Data retention, backup and rollback

The named data volume is persistent across normal `stop`, `restart` and container recreation. Never run `docker compose down -v`, delete volume, truncate DB or auto-reset as repair. Before updating a real deployment, human/operator must approve a consistent SQLite backup using SQLite backup API or stopped backend + consistent volume backup; do not copy only a live DB file in WAL mode. Test restores in an isolated volume, not in place. P0 schema v1 only; backend refuses unknown version, no destructive migrations. Restore/rollback operations are human-authorized. Revert to prior pinned application commit/image only if DB schema/API compatibility checked; backup separately. WO-05 documents exact reproducible commands for test environment and verifies restart/recreate; production backup/restore drills and operational monitoring beyond health are future work.
