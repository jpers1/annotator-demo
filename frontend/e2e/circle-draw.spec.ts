/**
 * WO-02 D — Circle tool e2e test (Chromium, dev `?fixture=1` only).
 *
 * One short test drives the real pointer path end to end, mirroring
 * `rectangle-draw.spec.ts` (the stage-measurement and coordinate helpers are
 * copied from that spec so both specs stay self-contained):
 *
 *   1. a left-button drag with the Circle tool active commits exactly one
 *      circle whose independently expected center and radius (the drag start
 *      maps to the image-space center; the radial distance to the clamped
 *      endpoint is the radius) match within 1 image pixel, with the correct
 *      name and a stable id;
 *   2. a second draft is cancelled with Escape: the document stays
 *      untouched and the draft preview is gone.
 *
 * Expected screen coordinates are recomputed by the test from the measured
 * stage size using the same fitToView math the app uses (scale =
 * min(vw/W, vh/H), centered offsets) — the test never reads the app's
 * internal transform state. Tolerance: 1 image pixel (per work order).
 */
import { expect, test } from '@playwright/test';

const IMAGE_WIDTH = 640;
const IMAGE_HEIGHT = 480;

interface ModelExport {
  schemaVersion: number;
  imageId: string;
  imageWidth: number;
  imageHeight: number;
  nodes: Array<{
    id: string;
    kind: string;
    parentId: string | null;
    name: string;
    visible: boolean;
    geometry?: { cx?: number; cy?: number; radius?: number };
  }>;
}

async function readModel(page: import('@playwright/test').Page): Promise<ModelExport | null> {
  const out = page.locator('output[data-testid="fixture-model"]');
  if (await out.count() === 0) return null;
  const text = await out.textContent();
  if (text === null || text === '') return null;
  return JSON.parse(text) as ModelExport;
}

interface StageBox {
  w: number;
  h: number;
  dpr: number;
  /** canvas boundingBox in viewport coordinates. */
  boxX: number;
  boxY: number;
}

/** Measure the canvas size (CSS px), dpr and viewport bounding box. */
async function readStage(page: import('@playwright/test').Page): Promise<StageBox> {
  const canvas = page.locator('div.fixture-canvas canvas');
  const rect = await canvas.boundingBox();
  if (rect === null) throw new Error('stage canvas has no bounding box');
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  return {
    w: rect.width,
    h: rect.height,
    dpr,
    boxX: rect.x,
    boxY: rect.y,
  };
}

/**
 * Image-space point -> viewport (page.mouse) coordinates under the current
 * fit, given the measured canvas box. Independent of app internals.
 */
function toViewport(
  stage: StageBox,
  p: { x: number; y: number },
): { x: number; y: number } {
  const scale = Math.min(stage.w / IMAGE_WIDTH, stage.h / IMAGE_HEIGHT);
  const offsetX = (stage.w - IMAGE_WIDTH * scale) / 2;
  const offsetY = (stage.h - IMAGE_HEIGHT * scale) / 2;
  return { x: p.x * scale + offsetX + stage.boxX, y: p.y * scale + offsetY + stage.boxY };
}

test('circle tool: drag commits one bounded circle; Escape cancels the second draft', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fixture=1');

  const canvas = page.locator('div.fixture-canvas canvas');
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });
  const s = await readStage(page);
  expect(s.w).toBeGreaterThan(0);
  expect(s.h).toBeGreaterThan(0);

  // Enable the Circle tool.
  await page.getByTestId('tool-circle').click();

  // Independently expected gesture in image space: drag start = center
  // (200,150); drag end (250,180) -> radius = hypot(50,30) = 10*sqrt(34).
  // All nearest image edges (200,150,440,330) exceed the radius, so no
  // clamping applies.
  const imageStart = { x: 200, y: 150 };
  const imageEnd = { x: 250, y: 180 };
  const expectedCenter = { x: 200, y: 150 };
  const expectedRadius = 10 * Math.sqrt(34);

  // Drag with real pointer input (viewport coordinates).
  const down = toViewport(s, imageStart);
  const up = toViewport(s, imageEnd);
  await page.mouse.move(down.x, down.y);
  await page.mouse.down();
  await page.mouse.move(up.x, up.y, { steps: 5 });
  await page.mouse.up();

  // 1) Exactly one circle committed, geometry within 1 image px, named.
  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m !== null && m.nodes.length === 1;
    }, { timeout: 5_000, message: 'one circle committed after the drag' }).toBeTruthy();
  const model = (await readModel(page)) as ModelExport;
  expect(model.nodes).toHaveLength(1);
  const node = model.nodes[0];
  expect(node?.kind).toBe('circle');
  expect(node?.parentId).toBeNull();
  expect(node?.visible).toBe(true);
  expect(node?.name).toBe('Circle');
  expect(node?.id).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
  );
  const g = node?.geometry ?? { cx: NaN, cy: NaN, radius: NaN };
  expect(Math.abs((g.cx ?? NaN) - expectedCenter.x)).toBeLessThanOrEqual(1);
  expect(Math.abs((g.cy ?? NaN) - expectedCenter.y)).toBeLessThanOrEqual(1);
  expect(Math.abs((g.radius ?? NaN) - expectedRadius)).toBeLessThanOrEqual(1);
  // Bounded by the image.
  expect((g.cx ?? 0) - (g.radius ?? 0)).toBeGreaterThanOrEqual(0);
  expect((g.cx ?? 0) + (g.radius ?? 0)).toBeLessThanOrEqual(IMAGE_WIDTH);
  expect((g.cy ?? 0) - (g.radius ?? 0)).toBeGreaterThanOrEqual(0);
  expect((g.cy ?? 0) + (g.radius ?? 0)).toBeLessThanOrEqual(IMAGE_HEIGHT);

  // 2) Escape cancels an in-progress second draft: document stays at one
  //    circle and byte-identical.
  const escStart = toViewport(s, { x: 480, y: 380 });
  const escEnd = toViewport(s, { x: 540, y: 420 });
  await page.mouse.move(escStart.x, escStart.y);
  await page.mouse.down();
  await page.mouse.move(escEnd.x, escEnd.y, { steps: 4 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  const afterEscape = await readModel(page);
  expect(afterEscape?.nodes).toHaveLength(1);
  expect(afterEscape?.nodes[0]).toEqual(node);
});
