/**
 * WO-02 I — Resize-selected-circle e2e test (Chromium, dev `?fixture=1`).
 *
 * One short test drives the real pointer path for resizing the single
 * selected CIRCLE in Select mode, reusing the existing rectangle
 * Transformer with the circle configuration (keepRatio=true, corner-only
 * anchors):
 *
 *   1. a circle is committed at a known position (Circle tool, real drag:
 *      start = center, end = radial endpoint), then selected (Select
 *      tool, real interior click);
 *   2. the ACTUAL Konva transformer southeast (bottom-right) handle is
 *      located exactly as in `rectangle-resize.spec.ts` — with
 *      `ignoreStroke` and no padding the anchor center is the projected
 *      native box corner; for a circle the box is
 *      [cx-r, cy-r] to [cx+r, cy+r] — and a real left-button diagonal
 *      drag starts there and pulls the handle to an independently
 *      computed viewport point;
 *   3. on release the app normalizes the Konva preview to one native
 *      {cx, cy, radius} update (cx/cy from the node's local x/y, radius
 *      from the model radius times the uniform local scale), resets the
 *      temporary scale, and commits exactly one `updateShapeGeometry`:
 *      the expected center (the new box center, computed independently
 *      from the drag) and radius (half the new box side) are verified
 *      within 1 image pixel, the circle remains circular (a single
 *      radius, and the committed circle still fits its own bounding box
 *      exactly), and the gesture added exactly one undo entry;
 *   4. one Undo restores the PRE-RESIZE model in a single step
 *      (byte-identical document text).
 *
 * Helpers are self-contained, matching the other resize/draw specs.
 * Tolerance: 1 image pixel.
 */
import { expect, test } from '@playwright/test';

const IMAGE_WIDTH = 640;
const IMAGE_HEIGHT = 480;
// With `ignoreStroke` and no explicit padding (the Konva default), the
// bottom-right anchor's CENTER is exactly the projected native box corner
// (the Transformer's own, non-scaled transform). The drag starts exactly
// there.
const HANDLE_OFFSET = 0;

interface CircleGeometry {
  cx: number;
  cy: number;
  radius: number;
}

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
    geometry?: CircleGeometry;
  }>;
}

async function readModel(page: import('@playwright/test').Page): Promise<ModelExport | null> {
  const out = page.locator('output[data-testid="fixture-model"]');
  if ((await out.count()) === 0) return null;
  const text = await out.textContent();
  if (text === null || text === '') return null;
  return JSON.parse(text) as ModelExport;
}

async function readModelText(page: import('@playwright/test').Page): Promise<string> {
  const text = await page.locator('output[data-testid="fixture-model"]').textContent();
  if (text === null || text === '') throw new Error('model output not ready');
  return text;
}

interface StageBox {
  w: number;
  h: number;
  boxX: number;
  boxY: number;
}

async function readStage(page: import('@playwright/test').Page): Promise<StageBox> {
  const canvas = page.locator('div.fixture-canvas canvas');
  const rect = await canvas.boundingBox();
  if (rect === null) throw new Error('stage canvas has no bounding box');
  return { w: rect.width, h: rect.height, boxX: rect.x, boxY: rect.y };
}

/**
 * Image-space point -> viewport (page.mouse) coordinates under the fitted
 * view: independent fitToView math from the measured stage (scale =
 * min(vw/W, vh/H), centered offsets) — the same derivation
 * `rectangle-resize.spec.ts` uses, never the app's internal transform.
 */
function toViewport(stage: StageBox, p: { x: number; y: number }): { x: number; y: number } {
  const scale = Math.min(stage.w / IMAGE_WIDTH, stage.h / IMAGE_HEIGHT);
  const offsetX = (stage.w - IMAGE_WIDTH * scale) / 2;
  const offsetY = (stage.h - IMAGE_HEIGHT * scale) / 2;
  return {
    x: p.x * scale + offsetX + stage.boxX,
    y: p.y * scale + offsetY + stage.boxY,
  };
}

/** Real left-button drag between two VIEWPORT points. */
async function dragViewport(
  page: import('@playwright/test').Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

/** Real left-button click at a VIEWPORT point. */
async function clickViewport(
  page: import('@playwright/test').Page,
  p: { x: number; y: number },
): Promise<void> {
  await page.mouse.click(p.x, p.y);
}

/**
 * Viewport position of the SOUTHEAST (bottom-right) RESIZE HANDLE for the
 * given circle: the native box corner (cx + r, cy + r) under the current
 * view transform — with `ignoreStroke` and no padding the anchor's center
 * is exactly that projected corner.
 */
function handleCenter(stage: StageBox, g: CircleGeometry): { x: number; y: number } {
  const corner = toViewport(stage, { x: g.cx + g.radius, y: g.cy + g.radius });
  return { x: corner.x + HANDLE_OFFSET, y: corner.y + HANDLE_OFFSET };
}

test('circle resize: southeast handle drag commits one native circle, stays circular, one undo', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fixture=1');
  const canvas = page.locator('div.fixture-canvas canvas');
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });

  const s = await readStage(page);
  expect(s.w).toBeGreaterThan(0);

  // --- 1) commit one circle at a known position and select it ---
  await page.getByTestId('tool-circle').click();
  // Drag start = center (200,150); end (260,150) -> radius 60, exactly on
  // the horizontal midline band edge, fully inside the image.
  await dragViewport(
    page,
    toViewport(s, { x: 200, y: 150 }),
    toViewport(s, { x: 260, y: 150 }),
  );

  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m === null ? 0 : m.nodes.length;
    }, { timeout: 5_000, message: 'one circle committed' })
    .toBe(1);

  const baseline = (await readModel(page))!;
  const circleId = baseline.nodes.find((n) => n.kind === 'circle')!.id;
  const pre = (await readModel(page))!.nodes.find((n) => n.id === circleId)!.geometry!;
  expect(Math.abs(pre.cx - 200)).toBeLessThanOrEqual(1);
  expect(Math.abs(pre.cy - 150)).toBeLessThanOrEqual(1);
  expect(Math.abs(pre.radius - 60)).toBeLessThanOrEqual(1);

  // Select it with a real interior click (the Select hit path).
  await page.getByTestId('tool-select').click();
  await clickViewport(page, toViewport(s, { x: 200, y: 150 }));
  const statusText = await expect
    .poll(async () => (await page.locator('.fixture-status').textContent()) ?? '', {
      timeout: 5_000,
      message: 'status names the selected circle',
    })
    .toContain('Selected: Circle (circle)')
    .then(() => page.locator('.fixture-status').textContent());
  // A selection must not carry a stale resize status (it would indicate
  // the previous gesture misfired).
  expect(statusText ?? '').not.toContain('Resize rejected');

  // --- 2) drag the ACTUAL southeast transformer handle, diagonally ---
  const preResizeText = await readModelText(page);
  // The handle sits at the native box corner (cx + r, cy + r). Pull it
  // +40 image px right AND +40 image px down (an EQUAL-AXIS diagonal:
  // keepRatio projects a corner drag onto the 45° diagonal, so a
  // different-axis delta would not define the committed uniform scale).
  // The opposite (northwest) box corner (cx - r, cy - r) is FIXED, so the
  // new box is [cx - r, cx + r + 40] × [cy - r, cy + r + 40] and the
  // INDEPENDENT expected values (derived from the fixed corner and the
  // pointer, not from the pre-resize radius):
  //   side = 2r + 40  ->  radius = r + 20
  //   center = ((cx - r) + (cx + r + 40)) / 2 = cx + 20,  cy + 20
  const expected: CircleGeometry = {
    cx: pre.cx + 20,
    cy: pre.cy + 20,
    radius: pre.radius + 20,
  };
  await dragViewport(
    page,
    handleCenter(s, pre),
    toViewport(s, { x: pre.cx + pre.radius + 40, y: pre.cy + pre.radius + 40 }),
  );

  // --- 3) one native {cx, cy, radius} committed, circle stays circular ---
  await expect
    .poll(async () => {
      const m = await readModel(page);
      if (m === null) return false;
      const g = m.nodes.find((n) => n.id === circleId)?.geometry;
      return (
        g !== undefined &&
        Math.abs(g.cx - expected.cx) <= 1 &&
        Math.abs(g.cy - expected.cy) <= 1 &&
        Math.abs(g.radius - expected.radius) <= 1
      );
    }, { timeout: 5_000, message: 'resized circle committed (independent cx/cy/radius)' })
    .toBe(true);

  const resized = (await readModel(page))!.nodes.find((n) => n.id === circleId)!.geometry!;
  expect(Math.abs(resized.cx - expected.cx)).toBeLessThanOrEqual(1);
  expect(Math.abs(resized.cy - expected.cy)).toBeLessThanOrEqual(1);
  expect(Math.abs(resized.radius - expected.radius)).toBeLessThanOrEqual(1);
  // Still a single-radius circle, fully inside its own bounding box and
  // inside the image (the committed model has no separate width/height, so
  // circularity holds by construction; this asserts the bounds the domain
  // enforces, independently recomputed from the committed values).
  expect(resized.cx - resized.radius).toBeGreaterThanOrEqual(0);
  expect(resized.cx + resized.radius).toBeLessThanOrEqual(IMAGE_WIDTH);
  expect(resized.cy - resized.radius).toBeGreaterThanOrEqual(0);
  expect(resized.cy + resized.radius).toBeLessThanOrEqual(IMAGE_HEIGHT);

  // --- 4) one Undo restores the prior model in ONE step ---
  await page.getByTestId('history-undo').click();
  await expect
    .poll(async () => {
      const m = await readModel(page);
      if (m === null) return false;
      const g = m.nodes.find((n) => n.id === circleId)?.geometry;
      return (
        g !== undefined &&
        Math.abs(g.cx - 200) <= 1 &&
        Math.abs(g.cy - 150) <= 1 &&
        Math.abs(g.radius - 60) <= 1
      );
    }, { timeout: 5_000, message: 'one Undo restores the pre-resize geometry' })
    .toBe(true);
  // The undo restored the pre-resize document byte-for-byte (one history
  // step for the whole gesture).
  expect(await readModelText(page)).toBe(preResizeText);
  const afterUndo = (await readModel(page))!;
  expect(afterUndo.nodes).toHaveLength(1);
  const g0 = afterUndo.nodes.find((n) => n.id === circleId)!.geometry!;
  expect(Math.abs(g0.cx - 200)).toBeLessThanOrEqual(1);
  expect(Math.abs(g0.cy - 150)).toBeLessThanOrEqual(1);
  expect(Math.abs(g0.radius - 60)).toBeLessThanOrEqual(1);
});
