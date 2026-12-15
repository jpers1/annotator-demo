/**
 * Synthetic demo image for the WO-02 development fixture (dev + `?fixture=1`
 * only).
 *
 * AGENTS.md invariant 8: only synthetic or explicitly approved images are used
 * during development. Nothing is fetched or uploaded: the 640×480 image is
 * generated entirely in-memory on an offscreen canvas from pure math (a
 * vertical two-tone background with an axis-crossing mid-tone band), so the
 * bytes are deterministic, local and contain no real or sensitive content.
 */
import type { AnnotationDocument } from '../domain/types';

/** Original-image dimensions in image pixels (matches the WO-02 spec). */
export const FIXTURE_IMAGE_WIDTH = 640;
export const FIXTURE_IMAGE_HEIGHT = 480;

/** Stable document image identity for the synthetic fixture (v1 UUID). */
export const FIXTURE_IMAGE_ID = '00000000-0000-4000-8000-000000000002';

/** Deterministic synthetic pixels, drawn once into an offscreen canvas. */
export function createFixtureCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = FIXTURE_IMAGE_WIDTH;
  canvas.height = FIXTURE_IMAGE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    throw new Error('2D canvas context unavailable for synthetic fixture');
  }
  // Two-tone vertical split (left #cfd8e3, right #93a4b8).
  ctx.fillStyle = '#cfd8e3';
  ctx.fillRect(0, 0, FIXTURE_IMAGE_WIDTH, FIXTURE_IMAGE_HEIGHT);
  ctx.fillStyle = '#93a4b8';
  ctx.fillRect(FIXTURE_IMAGE_WIDTH / 2, 0, FIXTURE_IMAGE_WIDTH / 2, FIXTURE_IMAGE_HEIGHT);
  // Mid-tone axis band so later gesture tests have stable reference lines.
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(FIXTURE_IMAGE_WIDTH / 2 - 8, 0, 16, FIXTURE_IMAGE_HEIGHT);
  ctx.fillRect(0, FIXTURE_IMAGE_HEIGHT / 2 - 8, FIXTURE_IMAGE_WIDTH, 16);
  return canvas;
}

/**
 * Empty v1 document describing the synthetic fixture. No annotations are
 * shipped: the editor's document model starts empty for WO-02 slices.
 */
export function createFixtureDocument(): AnnotationDocument {
  return {
    schemaVersion: 1,
    imageId: FIXTURE_IMAGE_ID,
    imageWidth: FIXTURE_IMAGE_WIDTH,
    imageHeight: FIXTURE_IMAGE_HEIGHT,
    nodes: [],
  };
}

/** True when the dev-only fixture canvas must be shown. */
export function isFixtureRequested(): boolean {
  if (!import.meta.env.DEV) return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('fixture') === '1';
}
