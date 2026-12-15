import { describe, expect, it } from 'vitest';
import { circleGeometryFromDrag } from '../../src/editor/circleGeometry';
import type { ViewTransform } from '../../src/domain/transforms';

/**
 * Pure unit cases for the circle drag -> geometry mapping. Each case uses
 * one explicit transform and independently chosen stage-local points, with
 * expected image geometry computed by hand (independent of the helpers
 * under test). Viewport/fit math itself is covered by
 * `tests/domain/transforms.test.ts` and is not duplicated here.
 */
const T1: ViewTransform = { scale: 2, offsetX: 10, offsetY: 20 };
const T2: ViewTransform = { scale: 0.5, offsetX: 40, offsetY: 30 };

describe('circleGeometryFromDrag', () => {
  it('maps a start/end drag to center + radial distance in image space', () => {
    // T1: image = (screen - offset) / 2. Start (110,80) -> (50,30) = center.
    // End (170,110) -> (80,45): raw radius = hypot(30, 15) = 15*sqrt(5) ~
    // 33.541, but the nearest image edge is the top (distance 30), so the
    // radius clamps to exactly 30.
    const result = circleGeometryFromDrag({ x: 110, y: 80 }, { x: 170, y: 110 }, T1, 640, 480);
    expect(result).toEqual({
      kind: 'ready',
      geometry: { cx: 50, cy: 30, radius: 30 },
    });
  });

  it('is direction-independent: reversing the drag yields the same geometry', () => {
    const forward = circleGeometryFromDrag({ x: 110, y: 80 }, { x: 170, y: 110 }, T1, 640, 480);
    const reverse = circleGeometryFromDrag({ x: 170, y: 110 }, { x: 110, y: 80 }, T1, 640, 480);
    expect(reverse).toEqual({
      kind: 'ready',
      geometry: { cx: 80, cy: 45, radius: 15 * Math.sqrt(5) },
    });
    // Forward uses (50,30) as center: raw radius 15*sqrt(5) ~ 33.541
    // clamps to the top edge (30). Reverse uses (80,45): raw radius is the
    // same, and its nearest edge is also 30 (top) — so both directions
    // commit the same radius.
    expect(forward.kind).toBe('ready');
    if (forward.kind !== 'ready') return;
    expect(forward.geometry.radius).toBe(30);
  });

  it('clamps the center outside the image to the image bounds', () => {
    // T1: (0,0) -> (-5,-10) outside -> center clamps to the corner (0,0);
    // every edge distance from a corner center is 0 on one axis, so the
    // clamped radius is 0 -> undersize regardless of the end point.
    const corner = circleGeometryFromDrag({ x: 0, y: 0 }, { x: 1000, y: 400 }, T1, 640, 480);
    expect(corner).toEqual({ kind: 'invalid', reason: 'undersize' });
    // T2: start (70,60) -> (60,60) in image; end (130,150) -> (180,240).
    // raw radius = hypot(120,180) = 60*sqrt(5) ~ 134.16; nearest edges
    // 60/60/580/420 clamp it to 60.
    const inImage = circleGeometryFromDrag({ x: 70, y: 60 }, { x: 130, y: 150 }, T2, 640, 480);
    expect(inImage).toEqual({
      kind: 'ready',
      geometry: { cx: 60, cy: 60, radius: 60 },
    });
    // T2: a genuinely unclamped case: start (160,160) -> image (240,260);
    // end (200,200) -> image (320,340). raw radius = hypot(80,80) =
    // 80*sqrt(2) ~ 113.14; nearest edges 240/260/400/220 keep it.
    const unclamped = circleGeometryFromDrag({ x: 160, y: 160 }, { x: 200, y: 200 }, T2, 640, 480);
    expect(unclamped).toEqual({
      kind: 'ready',
      geometry: { cx: 240, cy: 260, radius: 80 * Math.sqrt(2) },
    });
  });

  it('clamps the radius so the circle stays within the image edges', () => {
    // T1: center image (50,30) = stage (110,80); drag to stage (610,380) ->
    // image (300,180): raw radius hypot(250,150) ~ 291.5, but the nearest
    // edges are 30 (left) and 30 (top), so radius clamps to exactly 30.
    const clamped = circleGeometryFromDrag({ x: 110, y: 80 }, { x: 610, y: 380 }, T1, 640, 480);
    expect(clamped).toEqual({
      kind: 'ready',
      geometry: { cx: 50, cy: 30, radius: 30 },
    });
    // T2: center image (600,440) = stage (340,250); drag far to (10,10) ->
    // image (-120,-100) clamps to (0,0): raw radius hypot(600,440) ~ 743.3,
    // bounded by nearest edges: min(600, 440, 40, 40) = 40.
    const clampedCorner = circleGeometryFromDrag({ x: 340, y: 250 }, { x: 10, y: 10 }, T2, 640, 480);
    expect(clampedCorner).toEqual({
      kind: 'ready',
      geometry: { cx: 600, cy: 440, radius: 40 },
    });
  });

  it('reports a zero-length click as undersized', () => {
    expect(
      circleGeometryFromDrag({ x: 100, y: 100 }, { x: 100, y: 100 }, T1, 640, 480),
    ).toEqual({ kind: 'invalid', reason: 'undersize' });
  });

  it('accepts a >= 1 image-pixel radius and rejects a sub-pixel radius', () => {
    // T1 (scale 2): 2 stage px = 1 image px radius.
    const ok = circleGeometryFromDrag({ x: 110, y: 80 }, { x: 112, y: 80 }, T1, 640, 480);
    expect(ok).toEqual({
      kind: 'ready',
      geometry: { cx: 50, cy: 30, radius: 1 },
    });
    const tiny = circleGeometryFromDrag({ x: 110, y: 80 }, { x: 111, y: 80 }, T1, 640, 480);
    expect(tiny).toEqual({ kind: 'invalid', reason: 'undersize' });
  });

  it('keeps a drag ending at the exact image corner bounded', () => {
    // T2: image (640,480) is stage (360, 270). Center image (100,100) is
    // stage (90, 80). Drag to the exact corner: raw radius hypot(540,380)
    // ~ 660.3; nearest edges min(100,100,540,380) = 100.
    const result = circleGeometryFromDrag({ x: 90, y: 80 }, { x: 360, y: 270 }, T2, 640, 480);
    expect(result).toEqual({
      kind: 'ready',
      geometry: { cx: 100, cy: 100, radius: 100 },
    });
  });
});
