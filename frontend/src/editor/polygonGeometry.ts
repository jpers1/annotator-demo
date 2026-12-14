/**
 * WO-02 slice E — pure polygon-drawing gesture geometry.
 *
 * Polygon vertices are recorded AT CLICK TIME in image coordinates: each
 * click is mapped through the CURRENT view transform (`screenToImage`,
 * inverse mapping — AGENTS.md invariant 2: stored coordinates are always
 * original image pixels, viewport-independent). The draft therefore never
 * retains screen positions or a frozen transform: a pan between vertices
 * (or a wheel zoom) changes the view, and the NEXT click is simply mapped
 * through that new view — each recorded vertex stays exactly where it was
 * clicked. A polygon draft cannot be started while panning is armed (Pan
 * tool / held Space), so a pan can never move the view underneath an
 * in-progress polygon gesture.
 *
 * Clicks OUTSIDE the image are ignored (the v1 contract bounds every vertex
 * to `[0,W] x [0,H]`, so out-of-image clicks can never contribute a valid
 * vertex), as are clicks whose image point equals an already recorded
 * vertex (no repeated closing point, no duplicate vertices — DATA_MODEL.md
 * "3–256 distinct vertex pairs"). Completeness (>= 3 vertices), bounds,
 * distinctness and minimum area are NOT decided here: the existing
 * `createShape` command runs `geometryError` (the shared document contract)
 * and either commits one history step on Enter/Finish or fails without
 * touching the document.
 *
 * Pure: no renderer, React, DOM or document-model imports — the unit tests
 * compare against hand-computed image geometry.
 */
import { screenToImage } from '../domain/transforms';
import type { PolygonGeometry } from '../domain/types';
import type { ViewTransform } from '../domain/transforms';

/**
 * Map one click to an image-space vertex through the CURRENT view
 * (`screenToImage`). Returns `null` when the click falls outside the image
 * rectangle `[0,W] x [0,H]` (the caller ignores it) — the point is never
 * clamped, so out-of-image clicks can never contribute a vertex.
 */
export function polygonClickToImage(
  position: { x: number; y: number },
  transform: ViewTransform,
  imageWidth: number,
  imageHeight: number,
): { x: number; y: number } | null {
  const image = screenToImage(transform, position);
  if (
    image.x < 0 ||
    image.y < 0 ||
    image.x > imageWidth ||
    image.y > imageHeight
  ) {
    return null;
  }
  return { x: image.x, y: image.y };
}

/**
 * Append a click to a running vertex list, in image coordinates. A click
 * whose image point equals an already recorded vertex is ignored (no
 * repeated closing point, no duplicate vertices). Returns the new vertex
 * list, or `null` when the click was ignored.
 */
export function polygonAppendClick(
  existing: ReadonlyArray<{ x: number; y: number }>,
  imagePoint: { x: number; y: number },
): PolygonGeometry['points'] | null {
  if (existing.some((p) => p.x === imagePoint.x && p.y === imagePoint.y)) return null;
  return [...existing, { x: imagePoint.x, y: imagePoint.y }];
}
