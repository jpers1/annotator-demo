/**
 * Pure coordinate transforms between image space and screen (CSS pixel) space.
 *
 * Image space: finite original-image pixels, origin top-left, x right, y down
 * (AGENTS.md invariant 2). Screen space: CSS pixels of the canvas viewport.
 * The mapping is affine with a uniform scale plus translation:
 *
 *   screen = image * scale + offset
 *   image  = (screen - offset) / scale
 *
 * Zooming never rescales stored geometry: only this view transform changes.
 * No renderer imports; these functions are the contract the Konva adapter in
 * `src/editor/` must implement (and e2e tests must compare against).
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface ViewTransform {
  /** Uniform scale, image pixels per CSS pixel (> 0). */
  scale: number;
  /** Screen-space translation in CSS pixels. */
  offsetX: number;
  offsetY: number;
}

export const IDENTITY_TRANSFORM: ViewTransform = { scale: 1, offsetX: 0, offsetY: 0 };

function requireVec2(value: Vec2, label: string): void {
  if (!Number.isFinite(value.x) || !Number.isFinite(value.y)) {
    throw new RangeError(`${label} coordinates must be finite`);
  }
}

/** Map a point from image coordinates to screen (CSS pixel) coordinates. */
export function imageToScreen(t: ViewTransform, p: Vec2): Vec2 {
  requireVec2(p, 'image point');
  if (!Number.isFinite(t.scale) || !Number.isFinite(t.offsetX) || !Number.isFinite(t.offsetY)) {
    throw new RangeError('view transform must be finite');
  }
  return { x: p.x * t.scale + t.offsetX, y: p.y * t.scale + t.offsetY };
}

/** Map a point from screen (CSS pixel) coordinates to image coordinates. */
export function screenToImage(t: ViewTransform, p: Vec2): Vec2 {
  requireVec2(p, 'screen point');
  if (!Number.isFinite(t.scale) || t.scale === 0) {
    throw new RangeError('view transform scale must be a nonzero finite number');
  }
  if (!Number.isFinite(t.offsetX) || !Number.isFinite(t.offsetY)) {
    throw new RangeError('view transform must be finite');
  }
  return { x: (p.x - t.offsetX) / t.scale, y: (p.y - t.offsetY) / t.scale };
}

/**
 * Zoom to `newScale` keeping the image point under `pointer` fixed on screen
 * (pointer-relative wheel zoom). The new offset is derived from the old
 * transform so the pixel under the cursor does not move.
 */
export function zoomAtPoint(t: ViewTransform, newScale: number, pointer: Vec2): ViewTransform {
  if (!Number.isFinite(newScale) || newScale <= 0) {
    throw new RangeError(`newScale must be a positive finite number, got ${newScale}`);
  }
  requireVec2(pointer, 'pointer');
  const anchorImage = screenToImage(t, pointer);
  return {
    scale: newScale,
    offsetX: pointer.x - anchorImage.x * newScale,
    offsetY: pointer.y - anchorImage.y * newScale,
  };
}

/**
 * Compute a fit-to-viewport transform: the largest uniform scale with the
 * whole image visible, centered in the view (letterboxed).
 */
export function fitToView(
  imageWidth: number,
  imageHeight: number,
  viewWidth: number,
  viewHeight: number,
): ViewTransform {
  for (const [v, name] of [
    [imageWidth, 'imageWidth'],
    [imageHeight, 'imageHeight'],
    [viewWidth, 'viewWidth'],
    [viewHeight, 'viewHeight'],
  ] as const) {
    if (!Number.isFinite(v) || v <= 0) throw new RangeError(`${name} must be > 0`);
  }
  const scale = Math.min(viewWidth / imageWidth, viewHeight / imageHeight);
  return {
    scale,
    offsetX: (viewWidth - imageWidth * scale) / 2,
    offsetY: (viewHeight - imageHeight * scale) / 2,
  };
}

/** Clamp an image-space point to the image bounds (used by final gestures). */
export function clampToImage(p: Vec2, imageWidth: number, imageHeight: number): Vec2 {
  requireVec2(p, 'point');
  if (!Number.isFinite(imageWidth) || !Number.isFinite(imageHeight)) {
    throw new RangeError('image dimensions must be finite');
  }
  return {
    x: Math.min(Math.max(p.x, 0), imageWidth),
    y: Math.min(Math.max(p.y, 0), imageHeight),
  };
}
