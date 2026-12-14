/**
 * WO-02 slice B1 — pure rectangle-drawing gesture geometry.
 *
 * Given the two stage-local (CSS pixel) points of a left-button drag and the
 * current fit `ViewTransform`, produces the normalized rectangle geometry the
 * domain `createShape` command will commit on pointer up:
 *
 *   1. both stage-local points are mapped to image coordinates with
 *      `screenToImage` (inverse of the fit transform — AGENTS.md invariant 2:
 *      stored coordinates are always original image pixels, never
 *      screen/device-pixel values);
 *   2. both image points are clamped to the image rectangle `[0,W] x [0,H]`
 *      with `clampToImage`;
 *   3. corners are normalized to top-left + positive size (either drag
 *      direction yields the same geometry — DATA_MODEL.md "Draw from either
 *      corner by normalizing min/max").
 *
 * A committed rectangle needs width and height >= 1 image pixel
 * (DATA_MODEL.md), so a normalized size below that floor yields
 * `{ kind: 'invalid' }`: the document must stay untouched. Zero-area drags
 * (clicks) and sub-pixel drags therefore never reach `createShape`.
 *
 * Pure: no renderer, React, DOM or model imports — the Konva adapter in
 * `FixtureCanvas.tsx` consumes this, and the e2e test compares against it.
 */
import { MIN_DIMENSION } from '../domain/validate';
import { clampToImage, screenToImage } from '../domain/transforms';
import type { RectangleGeometry } from '../domain/types';
import type { Vec2, ViewTransform } from '../domain/transforms';

export type RectangleGestureResult =
  | { kind: 'ready'; geometry: RectangleGeometry }
  | { kind: 'invalid'; reason: 'undersize' };

/**
 * Map a finished left-button drag (two stage-local points) to a valid,
 * normalized, image-bounded rectangle geometry, or report it as undersized.
 * Endpoints outside the image are clamped to the image, so the result is
 * always within `[0, imageWidth] x [0, imageHeight]`.
 */
export function rectangleGeometryFromDrag(
  start: Vec2,
  end: Vec2,
  transform: ViewTransform,
  imageWidth: number,
  imageHeight: number,
): RectangleGestureResult {
  const a = clampToImage(screenToImage(transform, start), imageWidth, imageHeight);
  const b = clampToImage(screenToImage(transform, end), imageWidth, imageHeight);
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const width = Math.abs(a.x - b.x);
  const height = Math.abs(a.y - b.y);
  if (width < MIN_DIMENSION || height < MIN_DIMENSION) {
    return { kind: 'invalid', reason: 'undersize' };
  }
  return { kind: 'ready', geometry: { x, y, width, height } };
}
