import { describe, expect, it } from 'vitest';
import { polygonAppendClick, polygonClickToImage } from '../../src/editor/polygonGeometry';
import type { ViewTransform } from '../../src/domain/transforms';

/**
 * Pure unit cases for the polygon click -> image-vertex mapping. Each case
 * uses one explicit transform and independently chosen stage-local points,
 * with expected image coordinates computed by hand
 * (image = (screen - offset) / scale — independent of the helpers under
 * test). Viewport/fit math itself is covered by
 * `tests/domain/transforms.test.ts` and is not duplicated here.
 */
const T1: ViewTransform = { scale: 2, offsetX: 10, offsetY: 20 };
const T2: ViewTransform = { scale: 0.5, offsetX: 40, offsetY: 30 };
const W = 640;
const H = 480;

describe('polygonClickToImage', () => {
  it('maps a stage-local click to image coordinates through the current view', () => {
    // T1: image = (screen - offset) / 2. (110, 80) -> (50, 30).
    expect(polygonClickToImage({ x: 110, y: 80 }, T1, W, H)).toEqual({ x: 50, y: 30 });
    // T2: image = (screen - offset) / 0.5. (160, 160) -> (240, 260).
    expect(polygonClickToImage({ x: 160, y: 160 }, T2, W, H)).toEqual({ x: 240, y: 260 });
  });

  it('accepts clicks exactly on the image boundary (inclusive [0,W] x [0,H])', () => {
    // T2: image (0,0) is stage-local (40, 30); (640,480) is (360, 270).
    expect(polygonClickToImage({ x: 40, y: 30 }, T2, W, H)).toEqual({ x: 0, y: 0 });
    expect(polygonClickToImage({ x: 360, y: 270 }, T2, W, H)).toEqual({ x: 640, y: 480 });
  });

  it('returns null for clicks outside the image (never clamped)', () => {
    // T2: (30, 30) -> (-20, 0) — outside on the left.
    expect(polygonClickToImage({ x: 30, y: 30 }, T2, W, H)).toBeNull();
    // T2: (370, 280) -> (660, 500) — outside on both axes.
    expect(polygonClickToImage({ x: 370, y: 280 }, T2, W, H)).toBeNull();
    // T1: (0, 0) -> (-5, -10) — outside at the stage corner.
    expect(polygonClickToImage({ x: 0, y: 0 }, T1, W, H)).toBeNull();
  });
});

describe('polygonAppendClick', () => {
  it('records the first vertex into an empty draft', () => {
    expect(polygonAppendClick([], { x: 50, y: 30 })).toEqual([{ x: 50, y: 30 }]);
  });

  it('appends distinct vertices in click order (immutable input)', () => {
    const existing = [{ x: 50, y: 30 }, { x: 200, y: 30 }];
    const next = polygonAppendClick(existing, { x: 200, y: 160 });
    expect(next).toEqual([
      { x: 50, y: 30 },
      { x: 200, y: 30 },
      { x: 200, y: 160 },
    ]);
    // The input list is not mutated (structural sharing).
    expect(existing).toHaveLength(2);
    expect(next).not.toBe(existing);
  });

  it('ignores a duplicate vertex (exact repeat of an existing point)', () => {
    const existing = [{ x: 50, y: 30 }, { x: 200, y: 30 }];
    expect(polygonAppendClick(existing, { x: 50, y: 30 })).toBeNull();
    expect(polygonAppendClick(existing, { x: 200, y: 30 })).toBeNull();
  });

  it('ignores a repeated closing point (a click back on the first vertex)', () => {
    const open = [
      { x: 100, y: 100 },
      { x: 300, y: 100 },
      { x: 300, y: 250 },
    ];
    // Clicking the first vertex again must NOT close/repeat the polygon.
    expect(polygonAppendClick(open, { x: 100, y: 100 })).toBeNull();
  });
});
