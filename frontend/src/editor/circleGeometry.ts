/**
 * WO-02 slice D — pure circle-drawing gesture geometry.
 *
 * Given the two stage-local (CSS pixel) points of a left-button drag and the
 * current fit `ViewTransform`, produces the circle geometry the domain
 * `createShape` command will commit on pointer up:
 *
 *   1. the stage-local drag start is mapped to image coordinates with
 *      `screenToImage` (inverse of the fit transform — AGENTS.md invariant 2:
 *      stored coordinates are always original image pixels, never
 *      screen/device-pixel values) and clamped to the image rectangle
 *      `[0,W] x [0,H]` with `clampToImage`; that point is the center;
 *   2. the radial distance from that (clamped) image center to the drag
 *      endpoint — the endpoint is mapped and clamped the same way — is the
 *      radius, clamped down so the whole circle stays inside the image
 *      (DATA_MODEL.md: cx±radius within [0,W], cy±radius within [0,H]).
 *      The radius is therefore bounded by the distance to the nearest image
 *      edge, which is independent of drag direction;
 *   3. a radius below 1 image pixel (DATA_MODEL.md) is reported as invalid:
 *      zero-length drags and sub-pixel drags never reach `createShape`.
 *
 * Pure: no renderer, React, DOM or model imports — the Konva adapter in
 * `FixtureCanvas.tsx` consumes this, and the e2e test compares against it.
 */
import { MIN_DIMENSION } from '../domain/validate';
import { clampToImage, screenToImage } from '../domain/transforms';
import type { CircleGeometry } from '../domain/types';
import type { Vec2, ViewTransform } from '../domain/transforms';

export type CircleGestureResult =
  | { kind: 'ready'; geometry: CircleGeometry }
  | { kind: 'invalid'; reason: 'undersize' };

/**
 * Map a finished left-button drag (start = center, end = edge point) to a
 * valid, image-bounded circle geometry, or report it as undersized. The
 * center and the radial endpoint are both clamped to the image, and the
 * radius is clamped to the nearest image edge, so the result always lies
 * within `[0, imageWidth] x [0, imageHeight]`.
 */
export function circleGeometryFromDrag(
  start: Vec2,
  end: Vec2,
  transform: ViewTransform,
  imageWidth: number,
  imageHeight: number,
): CircleGestureResult {
  const center = clampToImage(screenToImage(transform, start), imageWidth, imageHeight);
  const edge = clampToImage(screenToImage(transform, end), imageWidth, imageHeight);
  // Bounded by the image: the radius cannot exceed the distance from the
  // center to the nearest image edge on either axis.
  const radius = Math.min(
    Math.hypot(edge.x - center.x, edge.y - center.y),
    center.x,
    center.y,
    imageWidth - center.x,
    imageHeight - center.y,
  );
  if (radius < MIN_DIMENSION) {
    return { kind: 'invalid', reason: 'undersize' };
  }
  return {
    kind: 'ready',
    geometry: { cx: center.x, cy: center.y, radius },
  };
}
