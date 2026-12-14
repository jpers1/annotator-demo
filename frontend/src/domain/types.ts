/**
 * Native, renderer-independent annotation document model (v1).
 *
 * These types mirror `contracts/annotation-document.v1.schema.json` and the
 * semantic invariants in `docs/DATA_MODEL.md`. Field names are identical to the
 * JSON contract; no renderer (Konva/React) fields are present or allowed.
 *
 * The document is the single source of truth. Konva nodes, serialized canvas
 * state, screenshots and the DOM are adapters only and must never be treated
 * as the model (AGENTS.md invariant 1).
 */

export const SCHEMA_VERSION = 1 as const;
export type SchemaVersion = typeof SCHEMA_VERSION;

/** A single image-space coordinate (finite, top-left origin, y down). */
export interface Point {
  x: number;
  y: number;
}

/** Axis-aligned rectangle: top-left corner plus size. */
export interface RectangleGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Circle: center plus radius. */
export interface CircleGeometry {
  cx: number;
  cy: number;
  radius: number;
}

/** Ordered, absolute vertices; implicitly closed. */
export interface PolygonGeometry {
  points: Point[];
}

export type ShapeGeometry = RectangleGeometry | CircleGeometry | PolygonGeometry;

export type ShapeKind = 'rectangle' | 'circle' | 'polygon';
export type NodeKind = ShapeKind | 'group';

/** Fields shared by every node. */
interface BaseNode {
  /** Stable canonical lowercase UUID; identity is the id, never the name. */
  id: string;
  kind: NodeKind;
  /** null for root nodes; otherwise the id of an existing group. */
  parentId: string | null;
  /** Trimmed nonempty display name (duplicates allowed). */
  name: string;
  /** Own visibility; effective visibility also requires all ancestors. */
  visible: boolean;
}

export interface RectangleNode extends BaseNode {
  kind: 'rectangle';
  geometry: RectangleGeometry;
}
export interface CircleNode extends BaseNode {
  kind: 'circle';
  geometry: CircleGeometry;
}
export interface PolygonNode extends BaseNode {
  kind: 'polygon';
  geometry: PolygonGeometry;
}
/** Logical container only: no geometry, never a render node. */
export interface GroupNode extends BaseNode {
  kind: 'group';
}

export type Node = RectangleNode | CircleNode | PolygonNode | GroupNode;

export interface AnnotationDocument {
  schemaVersion: SchemaVersion;
  /** Identifies the immutable image bytes this document annotates. */
  imageId: string;
  /** Decoded normal-orientation image width in pixels. */
  imageWidth: number;
  /** Decoded normal-orientation image height in pixels. */
  imageHeight: number;
  /**
   * Stable global sequence; also the global shape render order (earlier is
   * underneath later). Groups are skipped for rendering.
   */
  nodes: Node[];
}

/** Discriminated result: a command either yields a valid document or an explicit failure. */
export type CommandResult<TDocument extends AnnotationDocument = AnnotationDocument> =
  | { ok: true; document: TDocument }
  | { ok: false; error: string };
