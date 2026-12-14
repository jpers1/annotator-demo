# HTTP API contract — v1

All paths relative to same origin. Nginx proxies `/api/` and `/healthz`; no CORS. JSON responses use application/json; binary image responses use validated media type. Browser API base is relative `/api/v1`, not a baked server URL. Writes require `X-Annotation-Client: 1` and appropriate content type; this reduces simple cross-origin form attacks, is not authentication. No credentials in URLs. Use `Cache-Control: no-store` for API documents and image content. Use bounded upload/JSON sizes, safe filenames, no sensitive payload logging. Backend validates independently of frontend.

## Endpoints

| Method and path | Success | Behavior |
|---|---|---|
| `GET /healthz` | 200 `{"status":"ok"}` | DB accessible and expected schema; otherwise 503. |
| `GET /api/v1/images` | 200 `{"images":[...]}` | Metadata only, newest first (created_at desc, ID tie-break), no image bytes or documents. Empty list allowed. P0 no pagination; demo-scale collection only. |
| `PUT /api/v1/images/{id}` | 201 metadata (new); 200 metadata (idempotent retry) | Multipart form field `file` (one JPEG/PNG). Client supplies new UUID. Validate and atomically insert image + initial empty document rev 0. Same ID and same SHA-256/bytes returns existing metadata without resetting document; same ID different bytes 409. Never replace original. |
| `GET /api/v1/images/{id}/content` | 200 binary | Exact original bytes, validated MIME, `X-Content-Type-Options: nosniff`. Missing ID 404. |
| `GET /api/v1/images/{id}/document` | 200 envelope | `{revision,document}`; missing ID 404. |
| `PUT /api/v1/images/{id}/document` | 200 envelope | JSON `{baseRevision,document}`; validates v1, ID/dimensions and invariants; compare-and-swap revision; commit whole document and increment. Stale revision 409; no partial writes. |

Metadata shape (JSON keys fixed):

```json
{"id":"00000000-0000-4000-8000-000000000001","filename":"demo.png","mediaType":"image/png","width":640,"height":480,"byteLength":1234,"sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","createdAt":"2026-12-14T09:00:00Z"}
```

The values above are illustrative, not an actual fixture hash. `filename` is a sanitized display name only; no path lookup. Cap filename at 200 Unicode code points, use a safe default for empty/invalid names. Only canonical UUIDs in path. Upload bounds: max 20 MiB (20 × 1024² bytes), max 8192 each side, max 24,000,000 pixels. Pillow verifies actual JPEG/PNG, decodes safely, rejects invalid/truncated/animated image, decompression bomb or EXIF orientation other than absent/1; do not trust claimed MIME/extension. Preserve source bytes. Limit reverse proxy request body to 21 MiB including multipart overhead and enforce actual file cap in app; bounded file read. Limit document JSON request to 1 MiB, reject oversized before parsing (read bounded stream or equivalent), never allow non-finite numbers. Use only normal still JPEG/PNG, no SVG or remote URLs.

## Revision contract

`revision` and `baseRevision` are nonnegative integers (not bool or float); cap at JS safe integer, reject overflow. Document envelope example:

```json
{"revision":0,"document":{"schemaVersion":1,"imageId":"00000000-0000-4000-8000-000000000001","imageWidth":640,"imageHeight":480,"nodes":[]}}
```

Save sends the same document structure with `baseRevision` instead of `revision`. On success response contains new revision and submitted validated document. If expected revision mismatches, respond 409 with `code: "revision_conflict"` and `currentRevision`, no mutation. Do not auto-rebase or overwrite. A lost success response can cause a subsequent retry to conflict; P0 retains local draft, offers export and explicit reopen/discard. No auto conflict resolution.

## Errors

Use consistent JSON error `{"code":"...","message":"..."}` with optional `currentRevision` on document revision conflict. FastAPI validation handlers may produce equivalent structured validation details; do not echo raw sensitive input. Frontend handles non-JSON proxy failures safely. Required status classes: 400 malformed request or noncanonical path UUID, 403 missing/invalid write header, 404 unknown image, 409 immutable image mismatch or stale revision, 413 body/file too large, 415 unsupported decoded image format, 422 corrupt image/unsupported EXIF/invalid document/limits, 503 temporary DB unavailable. Avoid leaking tracebacks or SQL/path details. If framework validation naturally yields 422 instead of 400 for malformed typed body, document that exact behavior and test it; never turn invalid input into 2xx. Unexpected failures are generic 500. No redirects for API errors.

## Browser workflow

Open local picker: retain existing dirty document until explicit discard consent, generate upload UUID, upload file, then fetch metadata/doc/content and decode image; verify natural dimensions before replacing active workspace. On upload retry reuse the same UUID for the same selected file. Server list opens the same GET flow. Failed or stale open response cannot replace active document; serialize open actions or use request tokens. When successful, store decoded image locally for entire active session (revoke old object URLs only after switch). Opening new images requires server; no network during editing.

Explicit Save: freeze current valid document + current base revision, allow only one save in flight, leave editing enabled, and update saved baseline only on acknowledged successful response for that snapshot. Edits made during save remain dirty. Failed save/timeout/409 leaves document and history intact, visible error and retry/export; no forced reload. Prevent document switch during an in-flight save or protect it using request identity. Dirty navigation prompts for discard or cancel. JSON export serializes current local `document`, including unsaved edits, not API revision or image bytes; works while backend is stopped. Filename safe, no automatic upload of export. No import or offline queue in P0.
