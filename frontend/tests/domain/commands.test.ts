import { describe, expect, it } from 'vitest';
import {
  createShape,
  deleteNode,
  moveShape,
  newUuid,
  renameNode,
  updateShapeGeometry,
} from '../../src/domain/commands';
import { BoundedHistory } from '../../src/domain/history';
import type { AnnotationDocument } from '../../src/domain/types';
import { isCanonicalUuid, validateDocument } from '../../src/domain/validate';
import {
  bodyRect,
  deepFreeze,
  emptyDocument,
  loadFixture,
  regionACircle,
  regionBPolygon,
  subjectGroup,
} from '../helpers';

const RECT_ID = '00000000-0000-4000-8000-000000000003';
const GROUP_ID = '00000000-0000-4000-8000-000000000002';
const DETAILS_GROUP_ID = '00000000-0000-4000-8000-000000000004';
const CIRCLE_ID = '00000000-0000-4000-8000-000000000005';
const POLYGON_ID = '00000000-0000-4000-8000-000000000006';

describe('createShape', () => {
  it('appends a visible root rectangle at the end of render order', () => {
    const doc = deepFreeze(emptyDocument());
    const result = createShape(doc, {
      kind: 'rectangle',
      geometry: { x: 10, y: 20, width: 100, height: 50 },
      name: '  First region  ',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document.nodes).toHaveLength(1);
    const node = result.document.nodes[0];
    expect(node?.kind).toBe('rectangle');
    if (node !== undefined && node.kind === 'rectangle') {
      expect(node.parentId).toBeNull();
      expect(node.visible).toBe(true);
      expect(node.name).toBe('First region');
      expect(node.geometry).toEqual({ x: 10, y: 20, width: 100, height: 50 });
      expect(isCanonicalUuid(node.id)).toBe(true);
    }
    // Result is valid; the (deep-frozen) input stayed intact.
    expect(validateDocument(result.document).valid).toBe(true);
    expect(result.document).not.toBe(doc);
  });

  it('accepts a pregenerated id', () => {
    const doc = emptyDocument();
    const result = createShape(doc, {
      kind: 'circle',
      geometry: { cx: 320, cy: 240, radius: 40 },
      name: 'C',
      id: '99999999-9999-4999-8999-999999999999',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const node = result.document.nodes[0];
    expect(node?.id).toBe('99999999-9999-4999-8999-999999999999');
  });

  it('creates polygons with all vertices', () => {
    const doc = emptyDocument();
    const result = createShape(doc, {
      kind: 'polygon',
      geometry: {
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 0, y: 10 },
        ],
      },
      name: 'Tri',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(validateDocument(result.document as AnnotationDocument).valid).toBe(true);
  });

  it('rejects out-of-bounds geometry without mutation', () => {
    const doc = deepFreeze(emptyDocument());
    const result = createShape(doc, {
      kind: 'rectangle',
      geometry: { x: 600, y: 0, width: 100, height: 10 },
      name: 'Too far right',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('invalid_geometry');
    expect(doc.nodes).toHaveLength(0);
  });

  it('rejects blank and oversized names', () => {
    const doc = emptyDocument();
    const blank = createShape(doc, { kind: 'circle', geometry: { cx: 5, cy: 5, radius: 2 }, name: '   ' });
    expect(blank.ok).toBe(false);
    const long = createShape(doc, { kind: 'circle', geometry: { cx: 5, cy: 5, radius: 2 }, name: 'a'.repeat(101) });
    expect(long.ok).toBe(false);
  });

  it('rejects duplicate ids', () => {
    const doc = emptyDocument();
    const first = createShape(doc, {
      kind: 'circle',
      geometry: { cx: 5, cy: 5, radius: 2 },
      name: 'One',
      id: '77777777-7777-4777-8777-777777777777',
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = createShape(first.document, {
      kind: 'circle',
      geometry: { cx: 5, cy: 9, radius: 2 },
      name: 'Two',
      id: '77777777-7777-4777-8777-777777777777',
    });
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.error).toContain('duplicate_id');
  });

  it('rejects the 501st node', () => {
    const doc = emptyDocument();
    doc.nodes = Array.from({ length: 500 }, (_, i) => ({
      id: `55555555-5555-4555-8555-${String(10000000 + i).padStart(12, '0')}`,
      kind: 'rectangle' as const,
      parentId: null,
      name: `r${i}`,
      visible: true,
      geometry: { x: 0, y: 0, width: 1, height: 1 },
    }));
    const result = createShape(doc, {
      kind: 'circle',
      geometry: { cx: 5, cy: 5, radius: 2 },
      name: 'Over the limit',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('too_many_nodes');
  });

  it('refuses to edit an invalid document', () => {
    const broken = emptyDocument();
    broken.imageWidth = 0;
    const result = createShape(broken, {
      kind: 'circle',
      geometry: { cx: 5, cy: 5, radius: 2 },
      name: 'Nope',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('invalid_document');
  });
});

describe('moveShape', () => {
  it('translates a rectangle by the delta', () => {
    const doc = loadFixture();
    const result = moveShape(doc, RECT_ID, 10, -20);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const moved = result.document.nodes.find((n) => n.id === RECT_ID);
    expect(moved).toEqual({
      id: RECT_ID,
      kind: 'rectangle',
      parentId: GROUP_ID,
      name: 'Body',
      visible: true,
      geometry: { x: 50, y: 30, width: 220, height: 180 },
    });
    // Unrelated nodes keep their references (structural sharing).
    expect(result.document.nodes[0]).toBe(doc.nodes[0]);
  });

  it('translates every polygon vertex by the same delta', () => {
    const doc = loadFixture();
    const before = regionBPolygon(doc).geometry.points;
    const result = moveShape(doc, POLYGON_ID, 7, -3);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const afterNode = result.document.nodes.find((n) => n.id === POLYGON_ID);
    if (afterNode === undefined || afterNode.kind !== 'polygon') throw new Error('polygon missing');
    afterNode.geometry.points.forEach((p, i) => {
      const orig = before[i];
      if (orig === undefined) return;
      expect(p.x).toBeCloseTo(orig.x + 7, 12);
      expect(p.y).toBeCloseTo(orig.y - 3, 12);
    });
  });

  it('moves the circle center, keeps the radius', () => {
    const doc = loadFixture();
    const result = moveShape(doc, CIRCLE_ID, 1, 1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const c = result.document.nodes.find((n) => n.id === CIRCLE_ID);
    if (c === undefined || c.kind !== 'circle') throw new Error('circle missing');
    expect(c.geometry).toEqual({ cx: 191, cy: 151, radius: 50 });
  });

  it('rejects a move that leaves the image bounds (no partial application)', () => {
    const doc = deepFreeze(loadFixture());
    const result = moveShape(doc, RECT_ID, 1000, 0); // 40 + 1000 + 220 > 640
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('invalid_geometry');
    expect(doc.nodes).toHaveLength(loadFixture().nodes.length);
  });

  it('treats (0, 0) as a no-op returning the same document reference', () => {
    const doc = loadFixture();
    const result = moveShape(doc, RECT_ID, 0, 0);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document).toBe(doc);
  });

  it('rejects non-finite deltas', () => {
    const doc = loadFixture();
    const result = moveShape(doc, RECT_ID, Number.NaN, 0);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('invalid_delta');
  });
});

describe('updateShapeGeometry', () => {
  it('resizes a rectangle within bounds', () => {
    const doc = loadFixture();
    const result = updateShapeGeometry(doc, RECT_ID, { x: 40, y: 50, width: 100, height: 80 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const n = result.document.nodes.find((x) => x.id === RECT_ID);
    if (n === undefined || n.kind !== 'rectangle') throw new Error('rect missing');
    expect(n.geometry).toEqual({ x: 40, y: 50, width: 100, height: 80 });
  });

  it('rejects a resize that crosses the bottom edge', () => {
    const doc = loadFixture();
    const result = updateShapeGeometry(doc, RECT_ID, { x: 40, y: 400, width: 220, height: 180 });
    expect(result.ok).toBe(false);
  });

  it('rejects geometry for the wrong kind', () => {
    const doc = loadFixture();
    const result = updateShapeGeometry(doc, RECT_ID, { cx: 100, cy: 100, radius: 10 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('invalid_geometry');
  });

  it('is a no-op (same reference) for identical geometry', () => {
    const doc = loadFixture();
    const rect = bodyRect(doc);
    const result = updateShapeGeometry(doc, RECT_ID, { ...rect.geometry });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document).toBe(doc);
  });

  it('rejects unknown node ids', () => {
    const doc = loadFixture();
    const result = updateShapeGeometry(doc, '66666666-6666-4666-8666-666666666666', {
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('unknown_node');
  });
});

describe('renameNode', () => {
  it('stores the trimmed name on shapes and groups', () => {
    const doc = loadFixture();
    const shape = renameNode(doc, RECT_ID, '  Renamed body  ');
    expect(shape.ok).toBe(true);
    if (!shape.ok) return;
    const renamed = renameNode(shape.document, GROUP_ID, 'Renamed group');
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.document.nodes.find((n) => n.id === RECT_ID)?.name).toBe('Renamed body');
    expect(renamed.document.nodes.find((n) => n.id === GROUP_ID)?.name).toBe('Renamed group');
  });

  it('rejects blank and overlong names', () => {
    const doc = loadFixture();
    const blank = renameNode(doc, RECT_ID, '');
    expect(blank.ok).toBe(false);
    const long = renameNode(doc, RECT_ID, 'a'.repeat(101));
    expect(long.ok).toBe(false);
  });

  it('is a no-op (same reference) when the name is unchanged', () => {
    const doc = loadFixture();
    const result = renameNode(doc, RECT_ID, 'Body');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document).toBe(doc);
  });
});

describe('deleteNode', () => {
  it('removes a shape, preserving relative order of the rest', () => {
    const doc = loadFixture();
    const result = deleteNode(doc, POLYGON_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document.nodes).toHaveLength(4);
    expect(result.document.nodes.some((n) => n.id === POLYGON_ID)).toBe(false);
    expect(result.document.nodes.map((n) => n.id).slice(0, 3)).toEqual(
      doc.nodes.slice(0, 3).map((n) => n.id),
    );
  });

  it('removes a group together with its entire subtree', () => {
    const doc = loadFixture();
    const result = deleteNode(doc, GROUP_ID); // Subject contains everything
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document.nodes).toHaveLength(0);
  });

  it('removes a nested group with its descendants but keeps siblings', () => {
    const doc = loadFixture();
    const result = deleteNode(doc, DETAILS_GROUP_ID); // Details
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const ids = result.document.nodes.map((n) => n.id);
    expect(ids).toEqual([GROUP_ID, RECT_ID]);
  });

  it('rejects deleting an unknown node', () => {
    const doc = loadFixture();
    const result = deleteNode(doc, '66666666-6666-4666-8666-666666666666');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('unknown_node');
  });
});

describe('geometry ownership at the command boundary', () => {
  it('createShape copies rectangle geometry; later caller mutation cannot leak in', () => {
    const doc = emptyDocument();
    const callerGeo = { x: 10, y: 20, width: 100, height: 50 };
    const result = createShape(doc, { kind: 'rectangle', geometry: callerGeo, name: 'Owned' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const stored = result.document.nodes[0];
    if (stored === undefined || stored.kind !== 'rectangle') throw new Error('node missing');
    expect(stored.geometry).not.toBe(callerGeo);
    // Mutate the caller's original after the fact.
    callerGeo.x = 999;
    callerGeo.width = 1;
    expect(stored.geometry).toEqual({ x: 10, y: 20, width: 100, height: 50 });
  });

  it('createShape copies polygon points (array and point objects)', () => {
    const doc = emptyDocument();
    const callerPoints = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
    ];
    const result = createShape(doc, { kind: 'polygon', geometry: { points: callerPoints }, name: 'Tri' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const stored = result.document.nodes[0];
    if (stored === undefined || stored.kind !== 'polygon') throw new Error('node missing');
    expect(stored.geometry.points).not.toBe(callerPoints);
    expect(stored.geometry.points[0]).not.toBe(callerPoints[0]!);
    // Mutate the caller's point objects and array after the fact.
    callerPoints[0]!.x = 500;
    callerPoints.push({ x: 1, y: 1 });
    expect(stored.geometry.points).toHaveLength(3);
    expect(stored.geometry.points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
    ]);
  });

  it('updateShapeGeometry copies replacement geometry; later caller mutation cannot leak in', () => {
    const doc = loadFixture();
    const callerGeo = { x: 50, y: 50, width: 10, height: 10 };
    const result = updateShapeGeometry(doc, RECT_ID, callerGeo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const stored = result.document.nodes.find((n) => n.id === RECT_ID);
    if (stored === undefined || stored.kind !== 'rectangle') throw new Error('rect missing');
    expect(stored.geometry).not.toBe(callerGeo);
    callerGeo.x = -999;
    callerGeo.height = 5;
    expect(stored.geometry).toEqual({ x: 50, y: 50, width: 10, height: 10 });
  });

  it('caller mutation after commit cannot alter history snapshots', () => {
    const doc0 = emptyDocument();
    const history = new BoundedHistory<AnnotationDocument>(doc0);
    const callerGeo = { x: 10, y: 20, width: 100, height: 50 };
    const result = createShape(doc0, { kind: 'rectangle', geometry: callerGeo, name: 'Hist' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(history.commit(result.document)).toBe(true);
    // Walk back and forth, then mutate the caller's geometry.
    history.undo();
    history.redo();
    callerGeo.x = 4242;
    const present = history.getPresent();
    const presentNode = present.nodes[0];
    if (presentNode === undefined || presentNode.kind !== 'rectangle') throw new Error('node missing');
    expect(presentNode.geometry).toEqual({ x: 10, y: 20, width: 100, height: 50 });
    history.undo();
    expect(history.getPresent().nodes).toHaveLength(0); // initial snapshot intact
  });

  it('preserves same-reference no-op behavior (unchanged geometry)', () => {
    const doc = loadFixture();
    const rect = bodyRect(doc);
    const identical = { ...rect.geometry };
    const result = updateShapeGeometry(doc, RECT_ID, identical);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document).toBe(doc);
  });
});

describe('document immutability across commands', () => {
  it('never mutates a deep-frozen document', () => {
    const doc = deepFreeze(loadFixture());
    expect(() => moveShape(doc, RECT_ID, 5, 5)).not.toThrow();
    expect(() => renameNode(doc, RECT_ID, 'X')).not.toThrow();
    expect(() => deleteNode(doc, RECT_ID)).not.toThrow();
    expect(() =>
      createShape(doc, {
        kind: 'circle',
        geometry: { cx: 320, cy: 240, radius: 10 },
        name: 'New',
      }),
    ).not.toThrow();
    // Sanity: the frozen document is still the original fixture content.
    expect(bodyRect(doc).geometry.x).toBe(40);
    expect(subjectGroup(doc).name).toBe('Subject');
    expect(regionACircle(doc).geometry.radius).toBe(50);
    expect(regionBPolygon(doc).geometry.points).toHaveLength(4);
  });

  it('newUuid produces canonical unique ids', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newUuid()));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(isCanonicalUuid(id)).toBe(true);
  });
});
