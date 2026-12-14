/**
 * Pure, immutable document commands (create / update / move / rename / delete).
 *
 * Every command:
 *   - validates the input document first (an invalid document is never edited),
 *   - never mutates its input (structural sharing only),
 *   - returns a valid new document or an explicit, locatable failure,
 *   - returns the *same document reference* for no-ops so history can skip them.
 *
 * Grouping, ungrouping and visibility operations intentionally belong to WO-03
 * and are not implemented here.
 */

import type {
  AnnotationDocument,
  CircleGeometry,
  CommandResult,
  Node,
  Point,
  PolygonGeometry,
  RectangleGeometry,
  ShapeGeometry,
  ShapeKind,
} from './types';
import {
  geometryError,
  isCanonicalUuid,
  MAX_NODES,
  nameError,
  validateDocument,
} from './validate';

/** Generate a v4 UUID (stable, random, canonical lowercase). */
export function newUuid(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj !== undefined && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  // Fallback for contexts without randomUUID (still v4-shaped).
  const bytes = new Uint8Array(16);
  cryptoObj.getRandomValues(bytes);
  bytes[6] = (bytes[6] ?? 0) & 0x0f | 0x40;
  bytes[8] = (bytes[8] ?? 0) & 0x3f | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function boundsOf(doc: AnnotationDocument): { width: number; height: number } {
  return { width: doc.imageWidth, height: doc.imageHeight };
}

/**
 * Deep-copy shape geometry at the command boundary so commands never retain
 * mutable caller-owned references (objects or polygon point arrays).
 */
function cloneGeometry(geometry: ShapeGeometry): ShapeGeometry {
  if ('points' in geometry) {
    const points = geometry.points;
    return { points: points.map((point) => ({ x: point.x, y: point.y })) };
  }
  if ('cx' in geometry && 'cy' in geometry) {
    return { cx: geometry.cx, cy: geometry.cy, radius: geometry.radius };
  }
  return { x: geometry.x, y: geometry.y, width: geometry.width, height: geometry.height };
}

function fail(error: string): CommandResult {
  return { ok: false, error };
}

function ok(document: AnnotationDocument): CommandResult {
  return { ok: true, document };
}

/** Shared precondition: the document being edited must already be valid. */
function requireValid(doc: AnnotationDocument): string | null {
  const report = validateDocument(doc);
  return report.valid ? null : `invalid_document: ${report.errors[0] ?? 'unknown'}`;
}

function findNode(doc: AnnotationDocument, id: string): Node | undefined {
  return doc.nodes.find((node) => node.id === id);
}

export interface CreateShapeParams {
  kind: ShapeKind;
  geometry: ShapeGeometry;
  /** Trimmed to a nonempty name before storage. */
  name: string;
  /** Optional pregenerated canonical UUID (e.g. for retry-safe uploads). */
  id?: string;
}

/**
 * Append a new root shape at the end of the global render order.
 * New shapes are always visible root nodes (DATA_MODEL.md).
 */
export function createShape(
  doc: AnnotationDocument,
  params: CreateShapeParams,
): CommandResult {
  const invalid = requireValid(doc);
  if (invalid !== null) return fail(invalid);

  if (doc.nodes.length >= MAX_NODES) {
    return fail(`too_many_nodes: document already has ${MAX_NODES} nodes`);
  }
  const geometryProblem = geometryError(params.kind, params.geometry, boundsOf(doc));
  if (geometryProblem !== null) return fail(`invalid_geometry: ${geometryProblem}`);

  const trimmedName = params.name.trim();
  const nameProblem = nameError(trimmedName);
  if (nameProblem !== null) return fail(`invalid_name: ${nameProblem}`);

  const id = params.id !== undefined ? params.id : newUuid();
  if (!isCanonicalUuid(id)) {
    return fail('invalid_id: id must be a canonical lowercase UUID');
  }
  if (findNode(doc, id) !== undefined) {
    return fail(`duplicate_id: ${id} already exists`);
  }

  // Own the geometry: never retain the caller's mutable object/arrays.
  const geometry = cloneGeometry(params.geometry);

  let node: Node;
  switch (params.kind) {
    case 'rectangle':
      node = {
        id,
        kind: 'rectangle',
        parentId: null,
        name: trimmedName,
        visible: true,
        geometry: geometry as RectangleGeometry,
      };
      break;
    case 'circle':
      node = {
        id,
        kind: 'circle',
        parentId: null,
        name: trimmedName,
        visible: true,
        geometry: geometry as CircleGeometry,
      };
      break;
    case 'polygon':
      node = {
        id,
        kind: 'polygon',
        parentId: null,
        name: trimmedName,
        visible: true,
        geometry: geometry as PolygonGeometry,
      };
      break;
  }

  return ok({ ...doc, nodes: [...doc.nodes, node] });
}

function geometryEquals(a: ShapeGeometry, b: ShapeGeometry): boolean {
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if ('points' in a && 'points' in b) {
    const ap = a as PolygonGeometry;
    const bp = b as PolygonGeometry;
    if (ap.points.length !== bp.points.length) return false;
    return ap.points.every((p, i) => {
      const q = bp.points[i];
      return q !== undefined && q.x === p.x && q.y === p.y;
    });
  }
  if ('x' in a && 'y' in a && 'width' in a && 'height' in a) {
    if (!('x' in b && 'y' in b && 'width' in b && 'height' in b)) return false;
    const ar = a as RectangleGeometry;
    const br = b as RectangleGeometry;
    return ar.x === br.x && ar.y === br.y && ar.width === br.width && ar.height === br.height;
  }
  if ('cx' in a && 'cy' in a && 'radius' in a) {
    if (!('cx' in b && 'cy' in b && 'radius' in b)) return false;
    const ac = a as CircleGeometry;
    const bc = b as CircleGeometry;
    return ac.cx === bc.cx && ac.cy === bc.cy && ac.radius === bc.radius;
  }
  return false;
}

/**
 * Replace a shape's geometry (resize / explicit new geometry). The geometry
 * must match the node's kind, stay finite and within image bounds. A
 * byte-identical replacement is a no-op (same document reference).
 */
export function updateShapeGeometry(
  doc: AnnotationDocument,
  nodeId: string,
  geometry: ShapeGeometry,
): CommandResult {
  const invalid = requireValid(doc);
  if (invalid !== null) return fail(invalid);

  const node = findNode(doc, nodeId);
  if (node === undefined) return fail(`unknown_node: ${nodeId}`);
  if (node.kind === 'group') return fail('not_a_shape: groups have no geometry');

  const problem = geometryError(node.kind, geometry, boundsOf(doc));
  if (problem !== null) return fail(`invalid_geometry: ${problem}`);

  if (geometryEquals(geometry, node.geometry)) return ok(doc); // no-op

  const nodes = doc.nodes.map((n) =>
    n.id === nodeId ? ({ ...n, geometry: cloneGeometry(geometry) as RectangleGeometry } as Node) : n,
  );
  return ok({ ...doc, nodes });
}

/**
 * Translate a shape by (dx, dy). Rectangles move x/y, circles move cx/cy,
 * polygons translate every vertex by the same delta. Out-of-bounds results
 * are rejected wholesale (no partial application); (0, 0) is a no-op.
 */
export function moveShape(
  doc: AnnotationDocument,
  nodeId: string,
  dx: number,
  dy: number,
): CommandResult {
  const invalid = requireValid(doc);
  if (invalid !== null) return fail(invalid);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return fail('invalid_delta: dx/dy must be finite numbers');
  }
  if (dx === 0 && dy === 0) return ok(doc); // no-op

  const node = findNode(doc, nodeId);
  if (node === undefined) return fail(`unknown_node: ${nodeId}`);
  if (node.kind === 'group') return fail('not_a_shape: groups are not movable in P0');

  let moved: ShapeGeometry;
  if (node.kind === 'rectangle') {
    moved = {
      x: node.geometry.x + dx,
      y: node.geometry.y + dy,
      width: node.geometry.width,
      height: node.geometry.height,
    };
  } else if (node.kind === 'circle') {
    moved = { cx: node.geometry.cx + dx, cy: node.geometry.cy + dy, radius: node.geometry.radius };
  } else {
    const points: Point[] = node.geometry.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    moved = { points };
  }
  return updateShapeGeometry(doc, nodeId, moved);
}

/** Rename any node (shape or group). The stored name is the trimmed form. */
export function renameNode(
  doc: AnnotationDocument,
  nodeId: string,
  name: string,
): CommandResult {
  const invalid = requireValid(doc);
  if (invalid !== null) return fail(invalid);

  const trimmed = name.trim();
  const problem = nameError(trimmed);
  if (problem !== null) return fail(`invalid_name: ${problem}`);

  const node = findNode(doc, nodeId);
  if (node === undefined) return fail(`unknown_node: ${nodeId}`);
  if (node.name === trimmed) return ok(doc); // no-op

  const nodes = doc.nodes.map((n) => (n.id === nodeId ? { ...n, name: trimmed } : n));
  return ok({ ...doc, nodes });
}

/**
 * Delete a node; deleting a group also deletes its entire subtree
 * (confirmation is a UI concern, not a model concern). Relative order of the
 * remaining nodes is preserved.
 */
export function deleteNode(doc: AnnotationDocument, nodeId: string): CommandResult {
  const invalid = requireValid(doc);
  if (invalid !== null) return fail(invalid);

  const node = findNode(doc, nodeId);
  if (node === undefined) return fail(`unknown_node: ${nodeId}`);

  const toDelete = new Set<string>([nodeId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of doc.nodes) {
      if (n.parentId !== null && toDelete.has(n.parentId) && !toDelete.has(n.id)) {
        toDelete.add(n.id);
        changed = true;
      }
    }
  }

  const nodes = doc.nodes.filter((n) => !toDelete.has(n.id));
  return ok({ ...doc, nodes });
}
