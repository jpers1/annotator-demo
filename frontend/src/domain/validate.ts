/**
 * Structural + semantic validation for annotation documents (v1).
 *
 * Enforces `contracts/annotation-document.v1.schema.json` (structure, exact
 * key sets, UUID form, ranges) plus the cross-field invariants from
 * `docs/DATA_MODEL.md` that JSON Schema alone cannot express: finite numbers,
 * image-bounded geometry, polygon rules, hierarchy (dangling/self/shape
 * parents, cycles, depth), duplicate ids and name limits.
 *
 * Pure module: no renderer, DOM, React or HTTP imports (enforced by ESLint
 * in this directory).
 */

import type { Node, Point, ShapeKind } from './types';

export const MAX_NODES = 500;
export const MAX_GROUP_DEPTH = 8;
export const MAX_NAME_CODE_POINTS = 100;
export const MIN_DIMENSION = 1;
export const MAX_DIMENSION = 8192;
export const POLYGON_MIN_POINTS = 3;
export const POLYGON_MAX_POINTS = 256;
export const MIN_POLYGON_AREA = 0.5;

/** Canonical lowercase hyphenated UUID (same pattern as the JSON schema). */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface ValidationReport {
  valid: boolean;
  /** Empty when valid; every entry is a stable, locatable diagnostic. */
  errors: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isCanonicalUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Unicode code point count (not UTF-16 length), per DATA_MODEL.md. */
export function codePointLength(value: string): number {
  return Array.from(value).length;
}

/**
 * Name rule: stored names must already be trimmed (no leading/trailing
 * whitespace), nonempty, and at most 100 Unicode code points. JSON Schema
 * draft 2020-12 `maxLength` counts Unicode code points (not UTF-16 units),
 * so the code-point bound is the only length bound.
 *
 * Command input is trimmed by the commands themselves before storage; this
 * function is the contract for *stored* document names.
 */
export function nameError(name: unknown): string | null {
  if (typeof name !== 'string') return 'name must be a string';
  if (name !== name.trim()) return 'name must be trimmed (no leading/trailing whitespace)';
  if (name.length === 0) return 'name must be nonempty after trimming';
  if (codePointLength(name) > MAX_NAME_CODE_POINTS) {
    return `name exceeds ${MAX_NAME_CODE_POINTS} code points`;
  }
  return null;
}

function requireExactKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  errors: string[],
): boolean {
  const allowedSet = new Set(allowed);
  let ok = true;
  for (const key of Object.keys(value)) {
    if (!allowedSet.has(key)) {
      errors.push(`${path}: extra field "${key}" is not allowed`);
      ok = false;
    }
  }
  for (const key of allowed) {
    if (!(key in value)) {
      errors.push(`${path}: missing required field "${key}"`);
      ok = false;
    }
  }
  return ok;
}

/** Absolute shoelace area in square image pixels. */
export function polygonArea(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

interface Bounds {
  width: number;
  height: number;
}

function checkFiniteNumber(
  value: unknown,
  path: string,
  min: number,
  max: number,
  errors: string[],
): number | null {
  if (!isFiniteNumber(value)) {
    errors.push(`${path}: must be a finite number`);
    return null;
  }
  if (value < min || value > max) {
    errors.push(`${path}: ${value} outside allowed range [${min}, ${max}]`);
    return null;
  }
  return value;
}

function validatePoint(
  point: unknown,
  path: string,
  bounds: Bounds,
  errors: string[],
): Point | null {
  if (!isRecord(point)) {
    errors.push(`${path}: must be an object`);
    return null;
  }
  if (!requireExactKeys(point, ['x', 'y'], path, errors)) return null;
  const x = checkFiniteNumber(point.x, `${path}.x`, 0, bounds.width, errors);
  const y = checkFiniteNumber(point.y, `${path}.y`, 0, bounds.height, errors);
  return x === null || y === null ? null : { x, y };
}

/**
 * Validate one shape geometry against the image bounds. Exported so commands
 * can reject new geometry before applying it. Returns the first error, or null.
 */
export function geometryError(
  kind: ShapeKind,
  geometry: unknown,
  bounds: Bounds,
): string | null {
  const errors: string[] = [];
  validateGeometry(kind, geometry, 'geometry', bounds, errors);
  return errors.length > 0 ? errors[0] ?? 'invalid geometry' : null;
}

function validateGeometry(
  kind: ShapeKind,
  geometry: unknown,
  path: string,
  bounds: Bounds,
  errors: string[],
): void {
  if (!isRecord(geometry)) {
    errors.push(`${path}: must be an object`);
    return;
  }

  switch (kind) {
    case 'rectangle': {
      if (!requireExactKeys(geometry, ['x', 'y', 'width', 'height'], path, errors)) return;
      const x = checkFiniteNumber(geometry.x, `${path}.x`, 0, bounds.width, errors);
      const y = checkFiniteNumber(geometry.y, `${path}.y`, 0, bounds.height, errors);
      const width = checkFiniteNumber(geometry.width, `${path}.width`, MIN_DIMENSION, MAX_DIMENSION, errors);
      const height = checkFiniteNumber(geometry.height, `${path}.height`, MIN_DIMENSION, MAX_DIMENSION, errors);
      if (x !== null && width !== null && x + width > bounds.width) {
        errors.push(`${path}.x + ${path}.width exceeds image width ${bounds.width}`);
      }
      if (y !== null && height !== null && y + height > bounds.height) {
        errors.push(`${path}.y + ${path}.height exceeds image height ${bounds.height}`);
      }
      return;
    }
    case 'circle': {
      if (!requireExactKeys(geometry, ['cx', 'cy', 'radius'], path, errors)) return;
      const cx = checkFiniteNumber(geometry.cx, `${path}.cx`, 0, bounds.width, errors);
      const cy = checkFiniteNumber(geometry.cy, `${path}.cy`, 0, bounds.height, errors);
      const radius = checkFiniteNumber(geometry.radius, `${path}.radius`, MIN_DIMENSION, MAX_DIMENSION, errors);
      if (cx !== null && radius !== null && cx - radius < 0) {
        errors.push(`${path}.cx - ${path}.radius below 0`);
      }
      if (cx !== null && radius !== null && cx + radius > bounds.width) {
        errors.push(`${path}.cx + ${path}.radius exceeds image width ${bounds.width}`);
      }
      if (cy !== null && radius !== null && cy - radius < 0) {
        errors.push(`${path}.cy - ${path}.radius below 0`);
      }
      if (cy !== null && radius !== null && cy + radius > bounds.height) {
        errors.push(`${path}.cy + ${path}.radius exceeds image height ${bounds.height}`);
      }
      return;
    }
    case 'polygon': {
      if (!requireExactKeys(geometry, ['points'], path, errors)) return;
      const points = geometry.points;
      if (!Array.isArray(points)) {
        errors.push(`${path}.points: must be an array`);
        return;
      }
      if (points.length < POLYGON_MIN_POINTS || points.length > POLYGON_MAX_POINTS) {
        errors.push(
          `${path}.points: ${points.length} vertices, expected ${POLYGON_MIN_POINTS}-${POLYGON_MAX_POINTS}`,
        );
        return;
      }
      const parsed: Point[] = [];
      const seen = new Set<string>();
      points.forEach((point, index) => {
        const p = validatePoint(point, `${path}.points[${index}]`, bounds, errors);
        if (p === null) return;
        parsed.push(p);
        const key = `${p.x}\u0000${p.y}`;
        if (seen.has(key)) {
          errors.push(`${path}.points[${index}]: duplicate vertex (${p.x}, ${p.y})`);
        }
        seen.add(key);
      });
      if (parsed.length !== points.length) return;
      const first = parsed[0];
      const last = parsed[parsed.length - 1];
      if (
        first !== undefined &&
        last !== undefined &&
        first.x === last.x &&
        first.y === last.y
      ) {
        errors.push(`${path}.points: closing point is repeated`);
      }
      const area = polygonArea(parsed);
      if (area < MIN_POLYGON_AREA) {
        errors.push(`${path}: shoelace area ${area} below minimum ${MIN_POLYGON_AREA}`);
      }
      return;
    }
  }
}

const SHAPE_NODE_KEYS = ['id', 'kind', 'parentId', 'name', 'visible', 'geometry'];
const GROUP_NODE_KEYS = ['id', 'kind', 'parentId', 'name', 'visible'];

function validateNode(
  node: unknown,
  index: number,
  bounds: Bounds,
  errors: string[],
): void {
  const path = `nodes[${index}]`;
  if (!isRecord(node)) {
    errors.push(`${path}: must be an object`);
    return;
  }

  const kind = node.kind;
  if (kind === 'group') {
    if (!requireExactKeys(node, GROUP_NODE_KEYS, path, errors)) return;
  } else if (kind === 'rectangle' || kind === 'circle' || kind === 'polygon') {
    if (!requireExactKeys(node, SHAPE_NODE_KEYS, path, errors)) return;
  } else {
    errors.push(`${path}.kind: must be one of rectangle, circle, polygon, group`);
    return;
  }

  if (!isCanonicalUuid(node.id)) {
    errors.push(`${path}.id: must be a canonical lowercase UUID`);
  }
  if (node.parentId !== null && !isCanonicalUuid(node.parentId)) {
    errors.push(`${path}.parentId: must be null or a canonical lowercase UUID`);
  }
  const nameProblem = nameError(node.name);
  if (nameProblem !== null) {
    errors.push(`${path}.name: ${nameProblem}`);
  }
  if (typeof node.visible !== 'boolean') {
    errors.push(`${path}.visible: must be a boolean`);
  }

  if (kind !== 'group') {
    validateGeometry(kind, node.geometry, `${path}.geometry`, bounds, errors);
  }
}

function validateHierarchy(nodes: readonly Node[], errors: string[]): void {
  const byId = new Map<string, Node>();
  nodes.forEach((node, index) => {
    if (!isCanonicalUuid(node.id)) return; // already reported structurally
    if (byId.has(node.id)) {
      errors.push(`nodes[${index}].id: duplicate id ${node.id}`);
    } else {
      byId.set(node.id, node);
    }
  });

  const indexById = new Map<string, number>();
  nodes.forEach((node, index) => {
    if (isCanonicalUuid(node.id)) indexById.set(node.id, index);
  });

  // Parent references: exist, are groups, not self.
  nodes.forEach((node, index) => {
    if (node.parentId === null || !isCanonicalUuid(node.parentId)) return;
    if (node.parentId === node.id) {
      errors.push(`nodes[${index}].parentId: node cannot be its own parent`);
      return;
    }
    const parent = byId.get(node.parentId);
    if (parent === undefined) {
      errors.push(`nodes[${index}].parentId: dangling reference to ${node.parentId}`);
      return;
    }
    if (parent.kind !== 'group') {
      errors.push(
        `nodes[${index}].parentId: parent ${node.parentId} is a ${parent.kind}, must be a group`,
      );
    }
  });

  // Cycles: walk parent chains with a visited set.
  nodes.forEach((node, index) => {
    if (!isCanonicalUuid(node.id) || node.parentId === null) return;
    const visited = new Set<string>([node.id]);
    let cursor: string | null = node.parentId;
    while (cursor !== null && isCanonicalUuid(cursor)) {
      if (visited.has(cursor)) {
        errors.push(`nodes[${index}]: parent cycle detected through ${cursor}`);
        return;
      }
      visited.add(cursor);
      const parent = byId.get(cursor);
      cursor = parent !== undefined ? parent.parentId : null;
    }
  });

  // Depth: root group = level 1; max MAX_GROUP_DEPTH group levels;
  // shapes may have at most MAX_GROUP_DEPTH ancestor groups.
  const levelCache = new Map<string, number>();
  const visiting = new Set<string>();
  const groupLevel = (id: string): number => {
    const cached = levelCache.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0; // cycle: level unknown, already reported
    visiting.add(id);
    const node = byId.get(id);
    const level =
      node === undefined || node.kind !== 'group'
        ? 0
        : node.parentId === null
          ? 1
          : groupLevel(node.parentId) + 1;
    visiting.delete(id);
    levelCache.set(id, level);
    return level;
  };

  nodes.forEach((node, index) => {
    if (node.kind === 'group' && isCanonicalUuid(node.id)) {
      const level = groupLevel(node.id);
      if (level > MAX_GROUP_DEPTH) {
        errors.push(
          `nodes[${index}]: group nesting depth ${level} exceeds maximum ${MAX_GROUP_DEPTH}`,
        );
      }
    }
    if (node.kind !== 'group' && node.parentId !== null && isCanonicalUuid(node.parentId)) {
      const ancestors = groupLevel(node.parentId);
      if (ancestors > MAX_GROUP_DEPTH) {
        errors.push(
          `nodes[${index}]: ${ancestors} ancestor groups exceeds maximum ${MAX_GROUP_DEPTH}`,
        );
      }
    }
  });
}

/**
 * Full structural + semantic validation. The input is `unknown` on purpose:
 * this is the boundary where untrusted JSON (or programmatic input) becomes a
 * trusted `AnnotationDocument`. Never mutates the input.
 */
export function validateDocument(input: unknown): ValidationReport {
  const errors: string[] = [];

  if (!isRecord(input)) {
    return { valid: false, errors: ['document: must be an object'] };
  }
  if (
    !requireExactKeys(input, ['schemaVersion', 'imageId', 'imageWidth', 'imageHeight', 'nodes'], 'document', errors)
  ) {
    return { valid: false, errors };
  }

  if (typeof input.schemaVersion !== 'number' || input.schemaVersion !== 1) {
    errors.push(`document.schemaVersion: must be exactly 1, got ${String(input.schemaVersion)}`);
  }
  if (!isCanonicalUuid(input.imageId)) {
    errors.push('document.imageId: must be a canonical lowercase UUID');
  }
  const widthOk =
    typeof input.imageWidth === 'number' &&
    Number.isInteger(input.imageWidth) &&
    input.imageWidth >= MIN_DIMENSION &&
    input.imageWidth <= MAX_DIMENSION;
  const heightOk =
    typeof input.imageHeight === 'number' &&
    Number.isInteger(input.imageHeight) &&
    input.imageHeight >= MIN_DIMENSION &&
    input.imageHeight <= MAX_DIMENSION;
  if (!widthOk) {
    errors.push(
      `document.imageWidth: must be an integer in [${MIN_DIMENSION}, ${MAX_DIMENSION}]`,
    );
  }
  if (!heightOk) {
    errors.push(
      `document.imageHeight: must be an integer in [${MIN_DIMENSION}, ${MAX_DIMENSION}]`,
    );
  }

  if (!Array.isArray(input.nodes)) {
    errors.push('document.nodes: must be an array');
    return { valid: false, errors };
  }
  if (input.nodes.length > MAX_NODES) {
    errors.push(`document.nodes: ${input.nodes.length} nodes exceeds maximum ${MAX_NODES}`);
  }

  const bounds: Bounds = {
    width: widthOk ? (input.imageWidth as number) : Number.NaN,
    height: heightOk ? (input.imageHeight as number) : Number.NaN,
  };

  input.nodes.forEach((node, index) => validateNode(node, index, bounds, errors));

  // Hierarchy checks only make sense when every id is canonical and
  // references are otherwise intact; run them regardless and let the
  // structural errors above coexist.
  if (errors.length === 0) {
    validateHierarchy(input.nodes as readonly Node[], errors);
  } else {
    // Still report hierarchy-level problems when ids are structurally sound,
    // but never chase dangling strings from an already structurally broken doc.
    const allCanonical = input.nodes.every(
      (node) => isRecord(node) && isCanonicalUuid(node.id),
    );
    if (allCanonical) {
      validateHierarchy(input.nodes as readonly Node[], errors);
    }
  }

  return { valid: errors.length === 0, errors };
}
