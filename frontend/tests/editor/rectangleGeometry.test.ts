import { describe, expect, it } from 'vitest';
import { rectangleGeometryFromDrag } from '../../src/editor/rectangleGeometry';
import type { ViewTransform } from '../../src/domain/transforms';

/**
 * Pure unit cases for the rectangle drag -> geometry mapping. Each case uses
 * one explicit transform and independently chosen stage-local points, with
 * expected image geometry computed by hand (independent of the helpers
 * under test). Viewport/fit math itself is covered by
 * `tests/domain/transforms.test.ts` and is not duplicated here.
 */
const T1: ViewTransform = { scale: 2, offsetX: 10, offsetY: 20 };
const T2: ViewTransform = { scale: 0.5, offsetX: 40, offsetY: 30 };

describe('rectangleGeometryFromDrag', () => {
  it('maps a top-left-to-bottom-right drag to normalized image geometry', () => {
    // T1: image = (screen - offset) / 2. (110,80) -> (50,30); (250,140) -> (120,60).
    const result = rectangleGeometryFromDrag({ x: 110, y: 80 }, { x: 250, y: 140 }, T1, 640, 480);
    expect(result).toEqual({
      kind: 'ready',
      geometry: { x: 50, y: 30, width: 70, height: 30 },
    });
  });

  it('normalizes a reverse (bottom-right to top-left) drag to the same geometry', () => {
    const forward = rectangleGeometryFromDrag({ x: 110, y: 80 }, { x: 250, y: 140 }, T1, 640, 480);
    const reverse = rectangleGeometryFromDrag({ x: 250, y: 140 }, { x: 110, y: 80 }, T1, 640, 480);
    expect(reverse).toEqual(forward);
    expect(forward).toEqual({
      kind: 'ready',
      geometry: { x: 50, y: 30, width: 70, height: 30 },
    });
  });

  it('clamps endpoints outside the image to the image bounds', () => {
    // T1: (0,0) -> (-5,-10) and (1000,400) -> (495,190): the start point is
    // outside the image on both axes and must clamp to (0,0).
    const result = rectangleGeometryFromDrag({ x: 0, y: 0 }, { x: 1000, y: 400 }, T1, 640, 480);
    expect(result).toEqual({
      kind: 'ready',
      geometry: { x: 0, y: 0, width: 495, height: 190 },
    });
    // T2: (0,0) -> (-80,-60) outside; (1560,870) -> (3040,1680) far outside:
    // both endpoints clamp, yielding the whole image.
    const full = rectangleGeometryFromDrag({ x: 0, y: 0 }, { x: 1560, y: 870 }, T2, 640, 480);
    expect(full).toEqual({
      kind: 'ready',
      geometry: { x: 0, y: 0, width: 640, height: 480 },
    });
  });

  it('reports a zero-area click as undersized', () => {
    expect(
      rectangleGeometryFromDrag({ x: 100, y: 100 }, { x: 100, y: 100 }, T1, 640, 480),
    ).toEqual({ kind: 'invalid', reason: 'undersize' });
  });

  it('accepts a >= 1 image-pixel drag and rejects a sub-pixel drag', () => {
    // T1 (scale 2): 1 stage px = 0.5 image px -> undersized.
    const tiny = rectangleGeometryFromDrag({ x: 100, y: 100 }, { x: 101, y: 101 }, T1, 640, 480);
    expect(tiny).toEqual({ kind: 'invalid', reason: 'undersize' });
    // T1 (scale 2): 2 stage px = 1 image px -> ready.
    const ok = rectangleGeometryFromDrag({ x: 100, y: 100 }, { x: 102, y: 102 }, T1, 640, 480);
    expect(ok).toEqual({
      kind: 'ready',
      geometry: { x: 45, y: 40, width: 1, height: 1 },
    });
  });

  it('keeps a drag ending at the exact image corner valid and bounded', () => {
    // T2: image (640,480) is stage-local (40*640... no: 0.5*640+40, 0.5*480+30) = (360, 270).
    // Start at image (50,40) = stage (65, 50).
    const result = rectangleGeometryFromDrag({ x: 65, y: 50 }, { x: 360, y: 270 }, T2, 640, 480);
    expect(result).toEqual({
      kind: 'ready',
      geometry: { x: 50, y: 40, width: 590, height: 440 },
    });
  });
});
