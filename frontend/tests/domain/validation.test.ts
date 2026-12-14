import { describe, expect, it } from 'vitest';
import type { AnnotationDocument, Node } from '../../src/domain/types';
import { validateDocument } from '../../src/domain/validate';
import {
  asInvalidNode,
  bodyRect,
  loadFixture,
  regionACircle,
  regionBPolygon,
  subjectGroup,
} from '../helpers';

const SPARE_ID = '11111111-1111-4111-8111-111111111111';
const SPARE_ID_2 = '22222222-2222-4222-8222-222222222222';

function expectInvalid(mutate: (doc: AnnotationDocument) => void, snippet: string): void {
  const doc = loadFixture();
  mutate(doc);
  const report = validateDocument(doc);
  expect(report.valid, 'expected invalid, got valid').toBe(false);
  expect(
    report.errors.some((e) => e.includes(snippet)),
    `expected an error containing "${snippet}", got: ${JSON.stringify(report.errors)}`,
  ).toBe(true);
}

describe('structural violations', () => {
  it('rejects a non-object document', () => {
    const report = validateDocument(['not', 'a', 'document']);
    expect(report.valid).toBe(false);
    expect(report.errors[0]).toContain('must be an object');
  });

  it('rejects wrong schemaVersion (2)', () => {
    expectInvalid((d) => void (d.schemaVersion = 2 as never), 'schemaVersion');
  });

  it('rejects schemaVersion as string "1"', () => {
    expectInvalid((d) => void (d.schemaVersion = '1' as never), 'schemaVersion');
  });

  it('rejects extra top-level field', () => {
    expectInvalid(
      (d) => {
        (d as unknown as Record<string, unknown>).extra = 1;
      },
      'extra field "extra"',
    );
  });

  it('rejects missing top-level field', () => {
    expectInvalid(
      (d) => {
        delete (d as unknown as Record<string, unknown>).imageWidth;
      },
      'missing required field "imageWidth"',
    );
  });

  it('rejects malformed imageId', () => {
    expectInvalid((d) => void (d.imageId = 'not-a-uuid'), 'imageId');
  });

  it('rejects uppercase (non-canonical) imageId', () => {
    expectInvalid(
      (d) => void (d.imageId = 'abcdef01-2345-4678-89ab-cdef01234567'.toUpperCase()),
      'imageId',
    );
  });

  it.each([0, -1, 8193, 640.5, '640'] as const)('rejects imageWidth %p', (w) => {
    expectInvalid((d) => void (d.imageWidth = w as never), 'imageWidth');
  });

  it('rejects extra field on a node', () => {
    expectInvalid(
      (d) => {
        (subjectGroup(d) as unknown as Record<string, unknown>).zIndex = 5;
      },
      'extra field "zIndex"',
    );
  });

  it('rejects missing node field', () => {
    expectInvalid(
      (d) => {
        delete (subjectGroup(d) as unknown as Record<string, unknown>).name;
      },
      'missing required field "name"',
    );
  });

  it('rejects extra field on rectangle geometry', () => {
    expectInvalid(
      (d) => {
        (bodyRect(d).geometry as unknown as Record<string, unknown>).rotation = 10;
      },
      'extra field "rotation"',
    );
  });

  it('rejects extra field on polygon point', () => {
    expectInvalid(
      (d) => {
        const points = regionBPolygon(d).geometry.points;
        (points[0]! as unknown as Record<string, unknown>).z = 1;
      },
      'extra field "z"',
    );
  });

  it('rejects group carrying geometry', () => {
    expectInvalid(
      (d) => {
        d.nodes[0] = asInvalidNode({ ...subjectGroup(d), geometry: { x: 0, y: 0, width: 1, height: 1 } });
      },
      'extra field "geometry"',
    );
  });

  it('rejects rectangle node carrying circle geometry', () => {
    expectInvalid(
      (d) => {
        const b = bodyRect(d);
        d.nodes[1] = asInvalidNode({ ...b, geometry: { cx: 100, cy: 100, radius: 10 } });
      },
      'extra field "cx"',
    );
  });

  it('rejects unknown kind', () => {
    expectInvalid(
      (d) => {
        d.nodes[0] = asInvalidNode({ ...subjectGroup(d), kind: 'ellipse' });
      },
      'kind',
    );
  });

  it('rejects non-boolean visible', () => {
    expectInvalid(
      (d) => {
        d.nodes[0] = asInvalidNode({ ...subjectGroup(d), visible: 'true' });
      },
      'visible',
    );
  });
});

describe('id and name constraints', () => {
  it('rejects malformed node id', () => {
    expectInvalid(
      (d) => {
        d.nodes[0] = asInvalidNode({ ...subjectGroup(d), id: 'NOT-A-UUID' });
      },
      'nodes[0].id',
    );
  });

  it('rejects duplicate node ids', () => {
    expectInvalid(
      (d) => {
        d.nodes[4] = asInvalidNode({ ...regionBPolygon(d), id: bodyRect(d).id });
      },
      'duplicate id',
    );
  });

  it('rejects an empty stored name', () => {
    expectInvalid(
      (d) => {
        bodyRect(d).name = '';
      },
      'name must be nonempty',
    );
  });

  it.each(['   ', '\t\n'])('rejects all-whitespace stored name %p', (name) => {
    expectInvalid(
      (d) => {
        bodyRect(d).name = name;
      },
      'must be trimmed',
    );
  });

  it('rejects name longer than 100 code points', () => {
    expectInvalid(
      (d) => {
        bodyRect(d).name = 'a'.repeat(101);
      },
      'exceeds 100',
    );
  });

  it('accepts name of exactly 100 code points (boundary)', () => {
    const doc = loadFixture();
    bodyRect(doc).name = 'a'.repeat(100);
    expect(validateDocument(doc).valid).toBe(true);
  });

  // U+1D11E MUSICAL SYMBOL STAFF is a supplementary (non-BMP) character:
  // one code point but two UTF-16 units. 100 of them must be legal.
  const SUPPLEMENTARY = '\u{1D11E}';

  it('accepts a name of exactly 100 supplementary Unicode characters', () => {
    const doc = loadFixture();
    bodyRect(doc).name = SUPPLEMENTARY.repeat(100);
    expect(validateDocument(doc).valid).toBe(true);
  });

  it('rejects a name of 101 supplementary Unicode characters', () => {
    expectInvalid(
      (d) => {
        bodyRect(d).name = SUPPLEMENTARY.repeat(101);
      },
      'exceeds 100',
    );
  });

  it('rejects stored names that are not trimmed', () => {
    expectInvalid(
      (d) => {
        bodyRect(d).name = ' Body ';
      },
      'must be trimmed',
    );
  });

  it('rejects stored names with trailing whitespace only after content', () => {
    expectInvalid(
      (d) => {
        bodyRect(d).name = 'Body\t';
      },
      'must be trimmed',
    );
  });
});

describe('finite numbers and numeric coercion', () => {
  it('rejects NaN in rectangle width', () => {
    expectInvalid(
      (d) => {
        bodyRect(d).geometry.width = Number.NaN;
      },
      'finite number',
    );
  });

  it('rejects Infinity in circle cx', () => {
    expectInvalid(
      (d) => {
        regionACircle(d).geometry.cx = Number.POSITIVE_INFINITY;
      },
      'finite number',
    );
  });

  it('rejects -Infinity in polygon point y', () => {
    expectInvalid(
      (d) => {
        regionBPolygon(d).geometry.points[0]!.y = Number.NEGATIVE_INFINITY;
      },
      'finite number',
    );
  });

  it('rejects numeric strings as geometry values', () => {
    expectInvalid(
      (d) => {
        (bodyRect(d).geometry as unknown as Record<string, unknown>).x = '40';
      },
      'finite number',
    );
  });
});

describe('geometry bounds', () => {
  it('rejects rectangle extending past the right image edge', () => {
    expectInvalid(
      (d) => {
        bodyRect(d).geometry.x = 600; // 600 + 220 = 820 > 640
      },
      'exceeds image width',
    );
  });

  it('rejects rectangle with negative y', () => {
    expectInvalid(
      (d) => {
        bodyRect(d).geometry.y = -5;
      },
      'outside allowed range',
    );
  });

  it('rejects rectangle smaller than 1 px', () => {
    expectInvalid(
      (d) => {
        bodyRect(d).geometry.width = 0.5;
      },
      'outside allowed range',
    );
  });

  it('rejects circle extending past the left image edge', () => {
    expectInvalid(
      (d) => {
        regionACircle(d).geometry.radius = 200; // 190 - 200 < 0
      },
      'below 0',
    );
  });

  it('accepts circle exactly touching the right image edge (boundary)', () => {
    const doc = loadFixture();
    // cx=400, r=240, W=640: cx + r = 640 and cx - r = 160 >= 0;
    // cy=240, r=240, H=480: cy - r = 0 and cy + r = 480.
    regionACircle(doc).geometry = { cx: 400, cy: 240, radius: 240 };
    expect(validateDocument(doc).valid).toBe(true);
  });

  it('rejects polygon vertex outside the image', () => {
    expectInvalid(
      (d) => {
        regionBPolygon(d).geometry.points[0]!.x = 9999;
      },
      'outside allowed range',
    );
  });
});

describe('polygon rules', () => {
  function regularPolygonDoc(count: number): AnnotationDocument {
    const doc = loadFixture();
    regionBPolygon(doc).geometry.points = Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      return { x: 320 + 50 * Math.cos(angle), y: 240 + 50 * Math.sin(angle) };
    });
    return doc;
  }

  it('rejects a 2-vertex polygon', () => {
    expectInvalid(
      (d) => {
        regionBPolygon(d).geometry.points = [
          { x: 10, y: 10 },
          { x: 20, y: 20 },
        ];
      },
      '2 vertices',
    );
  });

  it('rejects a 257-vertex polygon', () => {
    expectInvalid(
      (d) => {
        const other = regularPolygonDoc(257);
        regionBPolygon(d).geometry = regionBPolygon(other).geometry;
      },
      '257 vertices',
    );
  });

  it('accepts 3 and 256 vertices (boundaries)', () => {
    expect(validateDocument(regularPolygonDoc(3)).valid).toBe(true);
    expect(validateDocument(regularPolygonDoc(256)).valid).toBe(true);
  });

  it('rejects duplicate vertices', () => {
    expectInvalid(
      (d) => {
        const p = regionBPolygon(d).geometry.points;
        p.push({ ...p[0]! });
      },
      'duplicate vertex',
    );
  });

  it('rejects a repeated closing point', () => {
    expectInvalid(
      (d) => {
        const p = regionBPolygon(d).geometry.points;
        p.push({ ...p[0]! });
      },
      'closing point is repeated',
    );
  });

  it('rejects a degenerate polygon with area below 0.5', () => {
    expectInvalid(
      (d) => {
        regionBPolygon(d).geometry.points = [
          { x: 100, y: 100 },
          { x: 110, y: 100 },
          { x: 105, y: 100.01 }, // area ~0.05
        ];
      },
      'below minimum 0.5',
    );
  });
});

describe('hierarchy, cycles and depth', () => {
  it('rejects dangling parent reference', () => {
    expectInvalid(
      (d) => {
        bodyRect(d).parentId = SPARE_ID;
      },
      'dangling reference',
    );
  });

  it('rejects self-parenting', () => {
    expectInvalid(
      (d) => {
        subjectGroup(d).parentId = subjectGroup(d).id;
      },
      'cannot be its own parent',
    );
  });

  it('rejects a shape used as parent', () => {
    expectInvalid(
      (d) => {
        regionACircle(d).parentId = bodyRect(d).id;
      },
      'must be a group',
    );
  });

  it('rejects a parent cycle between two groups', () => {
    const doc = loadFixture();
    doc.nodes.push(
      { id: SPARE_ID, kind: 'group', parentId: SPARE_ID_2, name: 'A', visible: true },
      { id: SPARE_ID_2, kind: 'group', parentId: SPARE_ID, name: 'B', visible: true },
    );
    const report = validateDocument(doc);
    expect(report.valid).toBe(false);
    expect(report.errors.some((e) => e.includes('cycle'))).toBe(true);
  });

  function chainOfGroups(count: number): AnnotationDocument {
    const doc = loadFixture();
    doc.nodes = [];
    let previousId: string | null = null;
    for (let i = 0; i < count; i += 1) {
      const id = `33333333-3333-4333-8333-${String(100000000000 + i)}`;
      const node: Node = {
        id,
        kind: 'group',
        parentId: previousId,
        name: `g${i}`,
        visible: true,
      };
      doc.nodes.push(node);
      previousId = id;
    }
    return doc;
  }

  it('accepts exactly 8 nested groups (boundary)', () => {
    expect(validateDocument(chainOfGroups(8)).valid).toBe(true);
  });

  it('rejects a 9th nested group level', () => {
    const report = validateDocument(chainOfGroups(9));
    expect(report.valid).toBe(false);
    expect(report.errors.some((e) => e.includes('depth'))).toBe(true);
  });

  it('rejects a shape with 9 ancestor groups', () => {
    const doc = chainOfGroups(9);
    const deepest = doc.nodes[8];
    if (deepest === undefined) throw new Error('chain too short');
    doc.nodes.push({
      id: '44444444-4444-4444-8444-444444444444',
      kind: 'rectangle',
      parentId: deepest.id,
      name: 'deep shape',
      visible: true,
      geometry: { x: 0, y: 0, width: 10, height: 10 },
    });
    const report = validateDocument(doc);
    expect(report.valid).toBe(false);
    expect(report.errors.some((e) => e.includes('ancestor groups'))).toBe(true);
  });
});

describe('node count limits', () => {
  function docWithRectangles(count: number): AnnotationDocument {
    const doc = loadFixture();
    doc.nodes = Array.from({ length: count }, (_, i) => ({
      id: `55555555-5555-4555-8555-${String(10000000 + i).padStart(12, '0')}`,
      kind: 'rectangle' as const,
      parentId: null,
      name: `r${i}`,
      visible: true,
      geometry: { x: 0, y: 0, width: 1, height: 1 },
    }));
    return doc;
  }

  it('accepts exactly 500 nodes (boundaries)', () => {
    expect(validateDocument(docWithRectangles(500)).valid).toBe(true);
  });

  it('rejects 501 nodes', () => {
    const report = validateDocument(docWithRectangles(501));
    expect(report.valid).toBe(false);
    expect(report.errors.some((e) => e.includes('501 nodes'))).toBe(true);
  });
});
