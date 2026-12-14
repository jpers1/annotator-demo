/**
 * WO-02 H — Resize-selected-rectangle e2e test (Chromium, dev `?fixture=1`).
 *
 * One short test drives the real pointer path for resizing the single
 * selected RECTANGLE in Select mode at a NON-1 zoom:
 *
 *   1. a rectangle is committed at a known position (Rectangle tool, real
 *      drag), then selected (Select tool, real interior click);
 *   2. the view is zoomed to a non-1 scale via the wheel;
 *   3. the ACTUAL Konva transformer handle is located in the browser — with
 *      `ignoreStroke` and no explicit padding the bottom-right anchor's
 *      center is exactly the projected native box corner (derived from the
 *      attached rectangle's model geometry via the fixture model output and
 *      the current view transform via the viewport output, in stage
 *      coordinates) — and a real left-button drag starts exactly there and
 *      pulls the handle to an independently computed viewport point;
 *   4. on release the app reads the node's local x/y and unit-scaled model
 *      width/height, resets the transient Konva scale, and commits exactly
 *      one `updateShapeGeometry` through `BoundedHistory`; all FOUR native
 *      values (x, y, width, height — each expected value computed
 *      independently from the handle drag delta / current scale) are
 *      verified within 1 image pixel, and the gesture added exactly one
 *      undo entry;
 *   5. one Undo restores the pre-resize geometry exactly and one Redo
 *      restores the resized geometry;
 *   6. an invalid resize (bottom-right handle dragged past the image's
 *      bottom edge so y + height > 480) is NEVER committed: the document
 *      stays byte-identical, a short status is shown, and the next gesture
 *      still works from the restored geometry (the transient scale was
 *      reset after the rejected attempt).
 *
 * Circle/polygon resizing is out of scope for this slice (the Transformer
 * attaches to a rectangle only). Helpers are self-contained, matching the
 * other draw specs. Tolerance: 1 image pixel.
 */
import { expect, test } from '@playwright/test';

const IMAGE_WIDTH = 640;
const IMAGE_HEIGHT = 480;
// The Transformer uses `ignoreStroke` and no explicit padding (the Konva
// default), so the bottom-right anchor's CENTER is exactly the projected
// native box corner (stage coordinates — the Transformer's own, non-scaled
// transform). The drag starts exactly there and the intended screen delta
// is added to that same start.
const HANDLE_OFFSET = 0;

interface RectGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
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
    geometry?: RectGeometry;
  }>;
}

interface Viewport {
  scale: number;
  offsetX: number;
  offsetY: number;
  zoomPct: number;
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

async function readViewport(page: import('@playwright/test').Page): Promise<Viewport | null> {
  const text = await page.locator('output[data-testid="fixture-viewport"]').textContent();
  if (text === null || text === '') return null;
  return JSON.parse(text) as Viewport;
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
 * Image-space point -> viewport (page.mouse) coordinates under the given
 * view transform: screen = image * scale + offset (the offset already
 * includes the canvas box origin via `stage`).
 */
function toViewport(
  vp: Viewport,
  stage: StageBox,
  p: { x: number; y: number },
): { x: number; y: number } {
  return {
    x: p.x * vp.scale + vp.offsetX + stage.boxX,
    y: p.y * vp.scale + vp.offsetY + stage.boxY,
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
 * Viewport position of the bottom-right RESIZE HANDLE for the given current
 * geometry: the node's bottom-right corner under the current view transform
 * (with `ignoreStroke` and no explicit padding, the anchor's center is
 * exactly that projected corner — HANDLE_OFFSET is 0).
 */
function handleCenter(
  vp: Viewport,
  stage: StageBox,
  g: RectGeometry,
): { x: number; y: number } {
  const corner = toViewport(vp, stage, { x: g.x + g.width, y: g.y + g.height });
  return { x: corner.x + HANDLE_OFFSET, y: corner.y + HANDLE_OFFSET };
}

test('rectangle resize: one selected rectangle at a non-1 scale, one undo, invalid resize is byte-identical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fixture=1');
  const canvas = page.locator('div.fixture-canvas canvas');
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });

  const s = await readStage(page);
  expect(s.w).toBeGreaterThan(0);
  // Fit transform from the measured stage (independent fitToView math).
  const fitScale = Math.min(s.w / IMAGE_WIDTH, s.h / IMAGE_HEIGHT);
  const fit = {
    scale: fitScale,
    offsetX: (s.w - IMAGE_WIDTH * fitScale) / 2,
    offsetY: (s.h - IMAGE_HEIGHT * fitScale) / 2,
    zoomPct: 100,
  };

  // --- 1) commit one rectangle at a known position and select it ---
  await page.getByTestId('tool-rectangle').click();
  await dragViewport(
    page,
    toViewport(fit, s, { x: 100, y: 100 }),
    toViewport(fit, s, { x: 200, y: 180 }),
  ); // rect x=100 y=100 w=100 h=80

  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m === null ? 0 : m.nodes.length;
    }, { timeout: 5_000, message: 'one rectangle committed' })
    .toBe(1);

  const baseline = (await readModel(page))!;
  const rectId = baseline.nodes.find((n) => n.kind === 'rectangle')!.id;
  // The draw gesture commits float image coordinates; check the known
  // expected position/size within the 1 image pixel tolerance (independent
  // fitToView/screenToImage math, same as the other draw specs).
  const preResize = (await readModel(page))!.nodes.find((n) => n.id === rectId)!.geometry!;
  expect(Math.abs(preResize.x - 100)).toBeLessThanOrEqual(1);
  expect(Math.abs(preResize.y - 100)).toBeLessThanOrEqual(1);
  expect(Math.abs(preResize.width - 100)).toBeLessThanOrEqual(1);
  expect(Math.abs(preResize.height - 80)).toBeLessThanOrEqual(1);

  // Select it with a real interior click (the Select hit path).
  await page.getByTestId('tool-select').click();
  await clickViewport(page, toViewport(fit, s, { x: 150, y: 140 }));
  await expect
    .poll(async () => (await page.locator('.fixture-status').textContent()) ?? '', {
      timeout: 5_000,
      message: 'status names the selected rectangle',
    })
    .toContain('Selected: Rectangle (rectangle)');

  // --- 2) zoom to a NON-1 scale via the wheel ---
  // Wheel over the left letterbox (image point (0, H/2) under the cursor).
  await page.mouse.move(s.boxX + 10, s.boxY + s.h / 2);
  await page.mouse.wheel(0, -100);
  await page.mouse.wheel(0, -100);
  await expect
    .poll(async () => (await readViewport(page))?.scale, {
      timeout: 5_000,
      message: 'view reflects the wheel zoom (a non-1 scale)',
    })
    .toBeGreaterThan(fitScale * 1.2);
  const vp = (await readViewport(page))!;

  // --- 3) drag the ACTUAL bottom-right transformer handle ---
  const preResizeText = await readModelText(page);
  // Independent expected result: pulling the bottom-right corner +40 image
  // px right and +25 image px down from the node's current bottom-right
  // corner (200,180), with the top-left corner fixed at (100,100), gives
  // exactly this geometry — each value computed independently.
  const expected: RectGeometry = { x: 100, y: 100, width: 140, height: 105 };
  const rectModel = (await readModel(page))!.nodes.find((n) => n.id === rectId)!.geometry!;
  await dragViewport(
    page,
    handleCenter(vp, s, rectModel),
    toViewport(vp, s, {
      x: rectModel.x + rectModel.width + 40,
      y: rectModel.y + rectModel.height + 25,
    }),
  );

  // --- 4) all four native values committed, each within 1 image px ---
  await expect
    .poll(async () => {
      const m = await readModel(page);
      if (m === null) return false;
      const g = m.nodes.find((n) => n.id === rectId)?.geometry;
      return (
        g !== undefined &&
        Math.abs(g.x - expected.x) <= 1 &&
        Math.abs(g.y - expected.y) <= 1 &&
        Math.abs(g.width - expected.width) <= 1 &&
        Math.abs(g.height - expected.height) <= 1
      );
    }, { timeout: 5_000, message: 'resized geometry committed (x/y/width/height independent)' })
    .toBe(true);

  const resized = (await readModel(page))!.nodes.find((n) => n.id === rectId)!.geometry!;
  expect(Math.abs(resized.x - expected.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(resized.y - expected.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(resized.width - expected.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(resized.height - expected.height)).toBeLessThanOrEqual(1);

  // --- 5) exactly one undo entry for the resize ---
  // One Undo restores the pre-resize document state (the draw's float
  // coordinates — the byte-identical snapshot is verified by the text
  // comparison below; the redo tail is exactly the resize entry, the
  // create is still behind it).
  await page.getByTestId('history-undo').click();
  await expect
    .poll(async () => {
      const m = await readModel(page);
      if (m === null) return false;
      const g = m.nodes.find((n) => n.id === rectId)?.geometry;
      return (
        g !== undefined &&
        Math.abs(g.x - 100) <= 1 &&
        Math.abs(g.y - 100) <= 1 &&
        Math.abs(g.width - 100) <= 1 &&
        Math.abs(g.height - 80) <= 1
      );
    }, { timeout: 5_000, message: 'one Undo restores the pre-resize geometry' })
    .toBe(true);
  // The undo restored the pre-resize document byte-for-byte (the snapshot
  // is the exact pre-resize state, so the full document text matches).
  expect(await readModelText(page)).toBe(preResizeText);
  const afterUndo = (await readModel(page))!;
  expect(afterUndo.nodes).toHaveLength(1);
  // The restored geometry is the PRE-RESIZE document state (the draw's
  // float coordinates — checked against the independent expected values
  // within the 1 image pixel tolerance, same as the draw assertion).
  const g0 = afterUndo.nodes.find((n) => n.id === rectId)!.geometry!;
  expect(Math.abs(g0.x - 100)).toBeLessThanOrEqual(1);
  expect(Math.abs(g0.y - 100)).toBeLessThanOrEqual(1);
  expect(Math.abs(g0.width - 100)).toBeLessThanOrEqual(1);
  expect(Math.abs(g0.height - 80)).toBeLessThanOrEqual(1);

  // One Redo restores the resized geometry only.
  await page.getByTestId('history-redo').click();
  await expect
    .poll(async () => {
      const m = await readModel(page);
      if (m === null) return false;
      const g = m.nodes.find((n) => n.id === rectId)?.geometry;
      return (
        g !== undefined &&
        Math.abs(g.x - expected.x) <= 1 &&
        Math.abs(g.width - expected.width) <= 1 &&
        Math.abs(g.height - expected.height) <= 1
      );
    }, { timeout: 5_000, message: 'one Redo restores the resized geometry' })
    .toBe(true);

  // --- 6) an invalid resize never changes the model ---
  // Current rect after the committed resize: x=100 y=100 w≈140 h≈105, so
  // the bottom edge sits near y=205. Drag the bottom-right handle +300
  // image px down: the new bottom edge would be ≈505 > 480, so
  // `updateShapeGeometry` is rejected wholesale.
  const invalidBefore = await readModelText(page);
  const current = (await readModel(page))!.nodes.find((n) => n.id === rectId)!.geometry!;
  await dragViewport(
    page,
    handleCenter(vp, s, current),
    toViewport(vp, s, {
      x: current.x + current.width,
      y: current.y + current.height + 300,
    }),
  );

  await expect
    .poll(async () => (await page.locator('.fixture-status').textContent()) ?? '', {
      timeout: 5_000,
      message: 'rejected resize shows a short status',
    })
    .toContain('Resize rejected');
  // The document is byte-identical (the rejected resize was never
  // committed; the renderer was restored to the model).
  expect(await readModelText(page)).toBe(invalidBefore);

  // The transient Konva scale was reset after the rejected attempt: the
  // NEXT resize gesture must still work from the restored geometry.
  await dragViewport(
    page,
    handleCenter(vp, s, current),
    toViewport(vp, s, {
      x: current.x + current.width,
      y: current.y + current.height + 20,
    }),
  );
  await expect
    .poll(async () => {
      const m = await readModel(page);
      if (m === null) return false;
      const g = m.nodes.find((n) => n.id === rectId)?.geometry;
      return g !== undefined && Math.abs(g.height - (current.height + 20)) <= 1;
    }, { timeout: 5_000, message: 'the next gesture works after a rejected attempt' })
    .toBe(true);
});
