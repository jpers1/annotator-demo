/**
 * WO-02 C1 — bounded cursor-relative wheel zoom + Fit button (Chromium, dev
 * `?fixture=1` only).
 *
 * One short smoke test drives a single off-center `page.mouse.wheel` step
 * over the fitted fixture and observes the view through the read-only dev
 * viewport output (`<output data-testid="fixture-viewport">`) plus one stable
 * stripe pixel — never through app-internal state:
 *
 *   1. initial fit: 100% and the independent fitToView scale/offsets;
 *   2. one wheel step in at an off-center cursor (polled — `page.mouse.wheel`
 *      does not await render): the scale changes and the image point under
 *      the cursor stays under it. The test compares `(cursor - offset)/scale`
 *      before and after the step with its own math: at the fitted transform
 *      this is the anchor image point, and at the zoomed transform it must
 *      equal the same point (independent of the app's zoomAtPoint);
 *   3. one stable pixel check: the center of the fixture's 16 px vertical
 *      stripe (image x = 320, 8 px inside both edges — no anti-aliasing) at
 *      the screen position computed from the observed zoomed transform;
 *   4. Fit restores the initial fitted view (100%, fitToView scale/offsets);
 *   5. zoom and Fit leave the document byte-identical (the read-only model
 *      output before and after).
 *
 * No pan exists in this slice, so cursor-anchored zoom plus Fit is the
 * complete view behavior under test.
 */
import { expect, test } from '@playwright/test';

const IMAGE_WIDTH = 640;
const IMAGE_HEIGHT = 480;
/** Stripe-center sample (image x = 320 is 8 px inside both stripe edges). */
const STRIPE_SAMPLE = { x: 320, y: 150 };
const STRIPE: [number, number, number] = [226, 232, 240]; // #e2e8f0 — vertical stripe

interface ViewportState {
  scale: number;
  offsetX: number;
  offsetY: number;
  zoomPct: number;
}

/** Read the read-only dev viewport output (scale/offsets/zoom%). */
async function readViewport(page: import('@playwright/test').Page): Promise<ViewportState> {
  const text = await page.locator('output[data-testid="fixture-viewport"]').textContent();
  if (text === null || text === '') {
    return { scale: NaN, offsetX: NaN, offsetY: NaN, zoomPct: NaN };
  }
  return JSON.parse(text) as ViewportState;
}

/** Poll until the viewport output satisfies `predicate` (wheel does not await render). */
async function waitForViewport(
  page: import('@playwright/test').Page,
  predicate: (v: ViewportState) => boolean,
  message: string,
): Promise<ViewportState> {
  await expect
    .poll(async () => predicate(await readViewport(page)), { timeout: 5_000, message })
    .toBe(true);
  const state = await readViewport(page);
  expect(
    Number.isFinite(state.scale) && state.scale > 0,
    `${message}: viewport output not ready`,
  ).toBe(true);
  return state;
}

/** Read the read-only dev model output as raw text (byte comparison). */
async function readModelText(page: import('@playwright/test').Page): Promise<string> {
  const text = await page.locator('output[data-testid="fixture-model"]').textContent();
  if (text === null || text === '') throw new Error('model output not ready');
  return text;
}

/** Stage-local (CSS px) size and viewport position of the canvas. */
async function readStageBox(
  page: import('@playwright/test').Page,
): Promise<{ w: number; h: number; x: number; y: number }> {
  const rect = await page.locator('div.fixture-canvas canvas').boundingBox();
  if (rect === null) throw new Error('stage canvas has no bounding box');
  return { w: rect.width, h: rect.height, x: rect.x, y: rect.y };
}

/** 1x1 canvas pixel at stage-local CSS (sx, sy), returned as [r,g,b,a]. */
async function sampleStagePixel(
  page: import('@playwright/test').Page,
  sx: number,
  sy: number,
): Promise<[number, number, number, number]> {
  return page.locator('div.fixture-canvas canvas').evaluate((c, args) => {
    if (!(c instanceof HTMLCanvasElement)) {
      throw new Error('stage element is not an HTMLCanvasElement');
    }
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (ctx === null) throw new Error('stage canvas has no 2d context');
    const d = ctx.getImageData(Math.round(args.px), Math.round(args.py), 1, 1).data;
    return [d[0], d[1], d[2], d[3]] as [number, number, number, number];
  }, { px: sx, py: sy });
}

/** Wait until the pixel at stage-local (sx, sy) matches [r,g,b] (opaque). */
async function expectPixelAt(
  page: import('@playwright/test').Page,
  sx: number,
  sy: number,
  expected: [number, number, number],
  message: string,
): Promise<void> {
  await expect
    .poll(async () => {
      const px = await sampleStagePixel(page, sx, sy);
      return (
        px[3] === 255 &&
        Math.abs(px[0] - expected[0]) <= 2 &&
        Math.abs(px[1] - expected[1]) <= 2 &&
        Math.abs(px[2] - expected[2]) <= 2
      );
    }, { timeout: 5_000, message })
    .toBe(true);
}

test('wheel zoom keeps the image point under an off-center cursor; Fit restores the initial view; the document is untouched', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto('/?fixture=1');
  const canvas = page.locator('div.fixture-canvas canvas');
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });

  // ---- Independent expected fit (recomputed from the measured stage box) ----
  const box = await readStageBox(page);
  const fitScale = Math.min(box.w / IMAGE_WIDTH, box.h / IMAGE_HEIGHT);
  const fitOffsetX = (box.w - IMAGE_WIDTH * fitScale) / 2;
  const fitOffsetY = (box.h - IMAGE_HEIGHT * fitScale) / 2;

  // Off-center cursor, in the plain left half (stage-local CSS px).
  const cursor = { x: box.w * 0.3, y: box.h * 0.55 };

  // The model starts empty and must never change.
  const modelBefore = await readModelText(page);
  expect(JSON.parse(modelBefore)).toMatchObject({ nodes: [] });

  // ---- 1. Initial fitted view: 100%, independent fitToView scale/offsets ----
  const v0 = await waitForViewport(page, (v) => v.zoomPct === 100, 'initial fitted view');
  expect(v0.scale).toBeCloseTo(fitScale, 6);
  expect(v0.offsetX).toBeCloseTo(fitOffsetX, 6);
  expect(v0.offsetY).toBeCloseTo(fitOffsetY, 6);
  // The image point under the cursor at the fitted transform (test-side math).
  const anchor = {
    x: (cursor.x - v0.offsetX) / v0.scale,
    y: (cursor.y - v0.offsetY) / v0.scale,
  };

  // ---- 2. One wheel step in at the off-center cursor (polled) ----
  await page.mouse.move(cursor.x + box.x, cursor.y + box.y);
  await page.mouse.wheel(0, -100);
  const v1 = await waitForViewport(
    page,
    (v) => v.zoomPct > 100 && Number.isFinite(v.scale),
    'scale rises after one wheel step',
  );
  expect(v1.scale, 'scale actually changed').not.toBeCloseTo(v0.scale, 6);
  // Independent cursor-anchor check: (cursor - offset)/scale must name the
  // SAME image point before and after the step. (1 CSS px covers the two
  // measurement chains: the CSS box size vs the box offset.)
  const imgUnderCursorAfter = {
    x: (cursor.x - v1.offsetX) / v1.scale,
    y: (cursor.y - v1.offsetY) / v1.scale,
  };
  expect(Math.abs(imgUnderCursorAfter.x - anchor.x)).toBeLessThanOrEqual(1 / v1.scale + 1e-9);
  expect(Math.abs(imgUnderCursorAfter.y - anchor.y)).toBeLessThanOrEqual(1 / v1.scale + 1e-9);

  // ---- 3. One stable pixel check: stripe center under the zoomed transform ----
  const stripeX = STRIPE_SAMPLE.x * v1.scale + v1.offsetX;
  const stripeY = STRIPE_SAMPLE.y * v1.scale + v1.offsetY;
  await expectPixelAt(page, stripeX, stripeY, STRIPE, 'zoomed view: stripe center renders at its new screen position');

  // ---- 4. Fit restores the initial fitted view ----
  await page.getByTestId('view-fit').click();
  const v3 = await waitForViewport(page, (v) => v.zoomPct === 100, 'Fit restores 100%');
  expect(v3.scale).toBeCloseTo(fitScale, 6);
  expect(v3.offsetX).toBeCloseTo(fitOffsetX, 6);
  expect(v3.offsetY).toBeCloseTo(fitOffsetY, 6);

  // ---- 5. Zoom and Fit left the document byte-identical ----
  expect(await readModelText(page), 'model output unchanged after zoom + Fit').toBe(modelBefore);
});
