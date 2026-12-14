import { describe, expect, it } from 'vitest';
import {
  clampToImage,
  fitToView,
  imageToScreen,
  screenToImage,
  zoomAtPoint,
} from '../../src/domain/transforms';
import type { Vec2, ViewTransform } from '../../src/domain/transforms';

function close(a: Vec2, b: Vec2): void {
  // Tolerance <= 1e-6 per TEST_STRATEGY.md for exact pure math.
  expect(a.x, `x: ${a.x} != ${b.x}`).toBeCloseTo(b.x, 6);
  expect(a.y, `y: ${a.y} != ${b.y}`).toBeCloseTo(b.y, 6);
}

describe('image <-> screen transforms (independent expected coordinates)', () => {
  it('maps known image points to known screen points', () => {
    const t: ViewTransform = { scale: 2, offsetX: 50, offsetY: 30 };
    // screen = image * 2 + offset
    close(imageToScreen(t, { x: 0, y: 0 }), { x: 50, y: 30 });
    close(imageToScreen(t, { x: 100, y: 50 }), { x: 250, y: 130 });
    close(imageToScreen(t, { x: 639.5, y: 479.99 }), { x: 1329, y: 989.98 });
  });

  it('inverts: known screen points back to known image points', () => {
    const t: ViewTransform = { scale: 2, offsetX: 50, offsetY: 30 };
    close(screenToImage(t, { x: 250, y: 130 }), { x: 100, y: 50 });
    close(screenToImage(t, { x: 50, y: 30 }), { x: 0, y: 0 });
  });

  it('round-trips arbitrary points within tolerance', () => {
    const t: ViewTransform = { scale: 1.733, offsetX: -123.456, offsetY: 78.9 };
    const samples: Vec2[] = [
      { x: 0, y: 0 },
      { x: 640, y: 480 },
      { x: 123.456, y: 0.001 },
      { x: 320.25, y: 240.75 },
    ];
    for (const p of samples) {
      close(screenToImage(t, imageToScreen(t, p)), p);
    }
  });

  it('identity transform is the identity', () => {
    const t: ViewTransform = { scale: 1, offsetX: 0, offsetY: 0 };
    close(imageToScreen(t, { x: 123, y: 456 }), { x: 123, y: 456 });
  });
});

describe('zoomAtPoint (pointer-relative zoom)', () => {
  it('keeps the image point under the pointer fixed when zooming in', () => {
    const t: ViewTransform = { scale: 1, offsetX: 0, offsetY: 0 };
    const pointer = { x: 100, y: 50 };
    const next = zoomAtPoint(t, 2, pointer);
    expect(next.scale).toBe(2);
    // New offset: pointer - imagePointAtPointer * newScale = (100,50) - (100,50)*2
    expect(next.offsetX).toBeCloseTo(-100, 12);
    expect(next.offsetY).toBeCloseTo(-50, 12);
    // The anchor image point (100,50) stays under the pointer.
    close(screenToImage(next, pointer), { x: 100, y: 50 });
    // An independent known point maps consistently in both transforms.
    const known = screenToImage(t, { x: 250, y: 120 }); // (250,120) at scale 1
    close(imageToScreen(next, known), { x: 400, y: 190 });
  });

  it('keeps the anchor fixed when zooming out back to identity', () => {
    const t: ViewTransform = { scale: 2, offsetX: -100, offsetY: -50 };
    const next = zoomAtPoint(t, 1, { x: 100, y: 50 });
    expect(next.scale).toBe(1);
    expect(next.offsetX).toBeCloseTo(0, 12);
    expect(next.offsetY).toBeCloseTo(0, 12);
    close(screenToImage(next, { x: 100, y: 50 }), { x: 100, y: 50 });
  });

  it('is stable across repeated zoom in/out at the same pointer', () => {
    let t: ViewTransform = { scale: 1, offsetX: 0, offsetY: 0 };
    const pointer = { x: 300, y: 200 };
    for (const s of [3, 1.5, 7, 1, 2.25]) {
      t = zoomAtPoint(t, s, pointer);
      close(screenToImage(t, pointer), { x: 300, y: 200 });
    }
    expect(t.scale).toBeCloseTo(2.25, 12);
  });

  it('rejects non-positive or non-finite scales', () => {
    const t: ViewTransform = { scale: 1, offsetX: 0, offsetY: 0 };
    expect(() => zoomAtPoint(t, 0, { x: 1, y: 1 })).toThrow(RangeError);
    expect(() => zoomAtPoint(t, -1, { x: 1, y: 1 })).toThrow(RangeError);
    expect(() => zoomAtPoint(t, Number.NaN, { x: 1, y: 1 })).toThrow(RangeError);
  });
});

describe('fitToView', () => {
  it('fits 640x480 into 1280x960 at scale 2 with no offset', () => {
    const t = fitToView(640, 480, 1280, 960);
    expect(t.scale).toBeCloseTo(2, 12);
    expect(t.offsetX).toBeCloseTo(0, 12);
    expect(t.offsetY).toBeCloseTo(0, 12);
  });

  it('letterboxes 640x480 into 800x400 (height-limited)', () => {
    const t = fitToView(640, 480, 800, 400);
    // scale = min(800/640, 400/480) = 400/480 = 5/6
    expect(t.scale).toBeCloseTo(5 / 6, 12);
    expect(t.offsetX).toBeCloseTo((800 - 640 * (5 / 6)) / 2, 12); // 133.333...
    expect(t.offsetY).toBeCloseTo(0, 12);
  });

  it('scales down for small viewports', () => {
    const t = fitToView(640, 480, 320, 240);
    expect(t.scale).toBeCloseTo(0.5, 12);
  });

  it('rejects non-positive dimensions', () => {
    expect(() => fitToView(0, 480, 800, 600)).toThrow(RangeError);
    expect(() => fitToView(640, 480, -1, 600)).toThrow(RangeError);
  });
});

describe('clampToImage', () => {
  it('clamps to [0, W] x [0, H] including edges', () => {
    expect(clampToImage({ x: -5, y: 10 }, 640, 480)).toEqual({ x: 0, y: 10 });
    expect(clampToImage({ x: 700, y: 500 }, 640, 480)).toEqual({ x: 640, y: 480 });
    expect(clampToImage({ x: 320, y: 240 }, 640, 480)).toEqual({ x: 320, y: 240 });
  });

  it('rejects non-finite input', () => {
    expect(() => clampToImage({ x: Number.NaN, y: 0 }, 640, 480)).toThrow(RangeError);
  });
});
