# Native annotation data contract v1

Normative structural schema: `../contracts/annotation-document.v1.schema.json`. Semantic invariants below are equally normative; JSON Schema alone does not enforce graph or geometry bounds. Shared fixture: `../contracts/examples/document-v1.json`. Use identical field names in TypeScript, Pydantic, persistence and export; don't add renderer fields.

## Document

```json
{
  "schemaVersion": 1,
  "imageId": "00000000-0000-4000-8000-000000000001",
  "imageWidth": 640,
  "imageHeight": 480,
  "nodes": [
    {"id":"00000000-0000-4000-8000-000000000002","kind":"rectangle","parentId":null,"name":"Region 1","visible":true,"geometry":{"x":30,"y":40,"width":120,"height":90}}
  ]
}
```

`imageId` identifies immutable bytes. `imageWidth`/`imageHeight` are decoded normal-orientation dimensions and must exactly match stored metadata. `schemaVersion` is exactly integer 1; reject unknown versions. UUIDs are canonical lowercase hyphenated strings; generate v4 UUIDs for new IDs. IDs unique within document; parent references use IDs. The `nodes` list is both a stable sequence and global shape render order (earlier underneath later; skip groups). Sibling order in the tree follows the same list order. All fields required; extra fields rejected. Names are trimmed nonempty Unicode text of at most 100 Unicode code points; duplicates allowed. Names are displayed as escaped text, never HTML. A document has max 500 nodes, max 8 nested group levels; empty document and empty groups valid.

| kind | geometry (required for shapes, absent for group) |
|---|---|
| rectangle | `{x,y,width,height}` — top-left and size |
| circle | `{cx,cy,radius}` — center and radius |
| polygon | `{points:[{x,y}, ...]}` — ordered absolute vertices, 3–256; implicit closure |
| group | no geometry; logical container only |

## Coordinates and geometry invariants

Image coordinate origin is upper-left, x increases right, y down. Continuous pixel-edge coordinates permit `[0,W] × [0,H]`, where `(W,H)` is the bottom-right image edge (not a pixel index). Numbers are finite real values, no strings, booleans, NaN or Infinity. No rounding to viewport pixels. Persist full numeric precision supported by JSON; comparison tolerance in tests <= 1e-6 for expected transforms.

- Rectangle width and height >= 1 image pixel, x/y >=0, x+width <=W, y+height <=H. Draw from either corner by normalizing min/max; no flips or rotation.
- Circle radius >=1 image pixel, cx±radius within `[0,W]`, cy±radius within `[0,H]`. Circle remains circular under resize.
- Polygon all vertices inside bounds, 3–256 distinct vertex pairs, no repeated closing point, absolute shoelace area >=0.5 square image pixels. Self-intersection detection is deliberately not included in P0; self-intersecting nonzero-area polygons can be stored, but downstream suitability is not guaranteed. Render standard nonzero fill; no holes or multiple contours.
- During a gesture, previews may be invalid; final command clamps an operation if straightforward or rejects/reverts it with a message. Never persist invalid geometry. No partially applied commands. A polygon move adds the same dx/dy to all points. Resize applies only rectangle/circle in P0. No arbitrary transform matrices, scale or rotation in model.

## Hierarchy, visibility and ordering

`parentId` is null (root) or refers to an existing group. Reject self-parenting, dangling references, shape parents, cycles, duplicate IDs and depth beyond 8 group levels. A shape may have up to eight ancestor groups. Groups at root count as level 1. Effective visibility is node `visible` AND all ancestor flags. Changing ancestor visibility never changes stored descendant flags. Hidden nodes remain in document/tree, but hidden shapes do not participate in canvas hit tests or transforms.

Group command: select >=2 siblings with identical `parentId`; reject mixed parent selections, invalid depth or node count. Add one group at the lowest selected array index with their prior parent, visible true, default nonempty name, then reparent selected nodes. All existing shape relative order stays unchanged. Ungroup: select exactly one group, promote direct children to former parent, remove group; preserve child names, geometry, own visibility and relative shape order. If hidden ancestor removed, effective visibility can change according to remaining flags. Empty group ungroup removes only itself. Delete selected groups includes descendants; require explicit confirmation; overlapping selection removes each node once. Group selection is tree-only; no group transform. New shapes are root nodes appended at end. No independent reorder UI or drag/drop reparenting in P0.

## Editor state and history

Transient view state, tool, selection, draft previews, history, image object URL, pending requests and revision are NOT persisted in document. `past/present/future` bounded snapshot history (at least 50 committed edits) stores plain immutable documents; use domain commands for edits. One completed gesture = one entry; no-op does not add entry; undo followed by new edit clears future. Undo/redo reconciles selected IDs with existing nodes. Opening a document resets history after dirty confirmation. Saving does not reset history. A dirty state is based on current document vs last acknowledged saved snapshot, not solely a boolean toggled by save.

## Database contract

Use one SQLite database file at configurable persistent `DATA_DIR` (default container `/data`), e.g. `/data/annotations.sqlite3`; WAL, foreign keys enabled per connection, busy timeout, one backend worker. SQL schema v1 (initial bootstrap only, exact DDL may be equivalent):

```sql
CREATE TABLE images (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('image/jpeg','image/png')),
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  byte_length INTEGER NOT NULL CHECK (byte_length > 0),
  sha256 TEXT NOT NULL,
  content BLOB NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE annotation_documents (
  image_id TEXT PRIMARY KEY REFERENCES images(id),
  revision INTEGER NOT NULL CHECK (revision >= 0),
  document_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

UTC ISO 8601 timestamps set by backend. `PRAGMA user_version=1` for initialized schema; initialize atomically only an empty/new database, reject unexpected version or incompatible existing schema. No destructive auto-reset. One document per image; upload creates image and empty document revision 0 in same transaction. Image metadata and content immutable. API `PUT document` atomically updates only when `revision = baseRevision` (conditional SQL update or equivalent transaction), increments revision once, returns only after commit. No deletion endpoints. DB JSON is canonical application-level representation; original image bytes are stored verbatim and served by ID. Database and WAL belong to the persistent volume; never commit them. This choice intentionally trades future storage scalability for simplest safe P0 persistence.
