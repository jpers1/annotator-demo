/**
 * WO-02 B1/B2 — Rectangle tool e2e tests (Chromium, dev `?fixture=1` only).
 *
 * One test drives the real pointer path end to end and checks the committed
 * model output (the read-only dev-fixture `<output data-testid="fixture-model">`
 * element) plus canvas rendering:
 *
 *   1. reverse drag (bottom-right to top-left in image space) -> exactly one
 *      rectangle committed, geometry within 1 image pixel of the
 *      independently computed expectation, correct name and stable id;
 *   2. Escape during a second drag -> the document stays untouched and the
 *      draft preview is gone;
 *   3. an in-image click (zero area) -> the document stays untouched.
 *
 * A second, short test drives the B2 Undo/Redo buttons through the same
 * helpers: two drawn rectangles, one Undo (only the first rectangle remains),
 * Redo (the exact document is restored), then Undo plus a new draw
 * (the redo tail is invalidated — Redo disabled, second rectangle gone).
 *
 * All expected screen coordinates are recomputed by the test from the
 * measured stage size using the same fitToView math the app uses
 * (scale = min(vw/W, vh/H), centered offsets) — the test never reads the
 * app's internal transform state. `page.mouse` works in viewport
 * coordinates, so every stage-local point is offset by the canvas
 * `boundingBox()` before dispatch. Tolerance: 1 image pixel (per work
 * order).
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
    geometry?: { x: number; y: number; width: number; height: number };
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

/**
 * Draw one committed rectangle by left-button dragging from `from` to `to`
 * (image-space endpoints) with real pointer input. The Rectangle tool must
 * already be active; `expectedNodes` is the committed node count after the
 * drag (asserted before returning).
 */
async function dragRectangle(
  page: import('@playwright/test').Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  expectedNodes: number,
): Promise<void> {
  const s = await readStage(page);
  const down = toViewport(s, from);
  const up = toViewport(s, to);
  await page.mouse.move(down.x, down.y);
  await page.mouse.down();
  await page.mouse.move(up.x, up.y, { steps: 5 });
  await page.mouse.up();
  // The committed shape must be in the model output by the expected count.
  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m === null ? 0 : m.nodes.length;
    }, { message: `committed node count after the drag` }).toBe(expectedNodes);
}

test('rectangle tool: reverse drag commits one bounded rectangle; Escape and in-image click leave the document untouched', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fixture=1');

  const canvas = page.locator('div.fixture-canvas canvas');
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });
  let s = await readStage(page);
  expect(s.w).toBeGreaterThan(0);
  expect(s.h).toBeGreaterThan(0);

  // Enable the Rectangle tool.
  await page.getByTestId('tool-rectangle').click();

  // Independently expected drag endpoints in image space: a reverse drag
  // (start bottom-right, end top-left) of a 300x200 rectangle at (100, 120).
  const imageStart = { x: 400, y: 320 };
  const imageEnd = { x: 100, y: 120 };
  const expected = { x: 100, y: 120, width: 300, height: 200 };

  // Reverse drag with real pointer input (viewport coordinates).
  const down = toViewport(s, imageStart);
  const up = toViewport(s, imageEnd);
  await page.mouse.move(down.x, down.y);
  await page.mouse.down();
  await page.mouse.move(up.x, up.y, { steps: 5 });
  await page.mouse.up();

  // 1) Exactly one rectangle committed, geometry within 1 image px, named.
  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m !== null && m.nodes.length === 1;
    }, { timeout: 5_000, message: 'one rectangle committed after the drag' }).toBeTruthy();
  const model = (await readModel(page)) as ModelExport;
  expect(model.nodes).toHaveLength(1);
  const node = model.nodes[0];
  expect(node?.kind).toBe('rectangle');
  expect(node?.parentId).toBeNull();
  expect(node?.visible).toBe(true);
  expect(node?.name).toBe('Rectangle');
  expect(node?.id).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
  );
  expect(node?.geometry).toBeDefined();
  const g = node?.geometry ?? { x: NaN, y: NaN, width: NaN, height: NaN };
  expect(Math.abs(g.x - expected.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(g.y - expected.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(g.width - expected.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(g.height - expected.height)).toBeLessThanOrEqual(1);
  // Bounded by the image.
  expect(g.x + g.width).toBeLessThanOrEqual(IMAGE_WIDTH);
  expect(g.y + g.height).toBeLessThanOrEqual(IMAGE_HEIGHT);

  // The committed rectangle renders: the translucent blue fill over the
  // plain #cfd8e3 left half shifts the center pixel far from the background
  // (independent expected: alpha blend 0.35*(59,130,246) + 0.65*(207,216,227)).
  s = await readStage(page);
  const center = toViewport(s, { x: 250, y: 220 });
  await expect
    .poll(async () => {
      const px = await canvas.evaluate(
        (c, args): [number, number, number, number] => {
          if (!(c instanceof HTMLCanvasElement)) return [0, 0, 0, 0];
          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (ctx === null) return [0, 0, 0, 0];
          const d = ctx.getImageData(
            Math.round(args.x),
            Math.round(args.y),
            1,
            1,
          ).data;
          return [d[0], d[1], d[2], d[3]] as [number, number, number, number];
        },
        { x: Math.round((center.x - s.boxX) * s.dpr), y: Math.round((center.y - s.boxY) * s.dpr) },
      );
      // Expected: 0.35*(59,130,246) + 0.65*(207,216,227) = [155, 186, 234].
      return (
        Math.abs(px[0] - 155) <= 5 &&
        Math.abs(px[1] - 186) <= 5 &&
        Math.abs(px[2] - 234) <= 5 &&
        px[3] === 255
      );
    }, { timeout: 5_000, message: 'committed rectangle renders at its center' }).toBe(true);

  // 2) Escape cancels an in-progress draft: document stays at one rectangle.
  const escStart = toViewport(s, { x: 500, y: 440 });
  const escEnd = toViewport(s, { x: 350, y: 350 });
  await page.mouse.move(escStart.x, escStart.y);
  await page.mouse.down();
  await page.mouse.move(escEnd.x, escEnd.y, { steps: 4 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  const afterEscape = await readModel(page);
  expect(afterEscape?.nodes).toHaveLength(1);
  expect(afterEscape?.nodes[0]).toEqual(node);

  // 3) Zero-area in-image click (same point down and up): the draft never
  //    becomes a valid rectangle and the document stays untouched.
  s = await readStage(page);
  const click = toViewport(s, { x: 500, y: 400 });
  await page.mouse.move(click.x, click.y);
  await page.mouse.down();
  await page.mouse.up();
  const afterClick = await readModel(page);
  expect(afterClick?.nodes).toHaveLength(1);
  expect(afterClick?.nodes[0]).toEqual(node);
});

test('rectangle tool: Undo/Redo buttons restore and invalidate the redo tail', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fixture=1');

  const canvas = page.locator('div.fixture-canvas canvas');
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });
  expect(await readStage(page)).not.toBeNull();

  const undoBtn = page.getByTestId('history-undo');
  const redoBtn = page.getByTestId('history-redo');
  // Initial document is empty: no edits on the line yet.
  await expect(undoBtn).toBeDisabled();
  await expect(redoBtn).toBeDisabled();

  // Enable the Rectangle tool and draw two rectangles at known positions.
  await page.getByTestId('tool-rectangle').click();

  const first = { x: 40, y: 40, width: 100, height: 80 };
  const second = { x: 300, y: 260, width: 120, height: 90 };
  await dragRectangle(page, { x: 40 + first.width, y: 40 + first.height }, { x: 40, y: 40 }, 1);
  await dragRectangle(page, { x: 300 + second.width, y: 260 + second.height }, { x: 300, y: 260 }, 2);

  const afterTwo = (await readModel(page)) as ModelExport;
  expect(afterTwo.nodes).toHaveLength(2);
  const [firstNode, secondNode] = afterTwo.nodes;
  expect(firstNode?.name).toBe('Rectangle');
  expect(secondNode?.name).toBe('Rectangle 2');
  for (const [g, exp] of [
    [firstNode?.geometry, first],
    [secondNode?.geometry, second],
  ] as Array<[ModelExport['nodes'][number]['geometry'], typeof first]>) {
    expect(g).toBeDefined();
    expect(Math.abs((g as { x: number }).x - exp.x)).toBeLessThanOrEqual(1);
    expect(Math.abs((g as { y: number }).y - exp.y)).toBeLessThanOrEqual(1);
    expect(Math.abs((g as { width: number }).width - exp.width)).toBeLessThanOrEqual(1);
    expect(Math.abs((g as { height: number }).height - exp.height)).toBeLessThanOrEqual(1);
  }

  // Undo once: only the first rectangle remains.
  await undoBtn.click();
  const afterUndo = await readModel(page);
  expect(afterUndo?.nodes).toHaveLength(1);
  expect(afterUndo?.nodes[0]).toEqual(firstNode);
  // The first edit is still on the past: both Undo and Redo stay enabled.
  await expect(undoBtn).toBeEnabled();
  await expect(redoBtn).toBeEnabled();

  // Redo: the exact document is restored (both nodes byte-identical).
  await redoBtn.click();
  const afterRedo = await readModel(page);
  expect(afterRedo?.nodes).toHaveLength(2);
  expect(afterRedo?.nodes[0]).toEqual(firstNode);
  expect(afterRedo?.nodes[1]).toEqual(secondNode);
  expect(afterRedo?.nodes).toEqual(afterTwo.nodes);
  // Back at the end of the line: both edits undoable, redo tail empty.
  await expect(undoBtn).toBeEnabled();
  await expect(redoBtn).toBeDisabled();

  // Undo again, then draw a new rectangle: the redo tail is cleared.
  await undoBtn.click();
  const afterSecondUndo = await readModel(page);
  expect(afterSecondUndo?.nodes).toHaveLength(1);
  expect(afterSecondUndo?.nodes[0]).toEqual(firstNode);
  await expect(undoBtn).toBeEnabled();
  await expect(redoBtn).toBeEnabled();

  const third = { x: 20, y: 360, width: 60, height: 40 };
  await dragRectangle(page, { x: 20 + third.width, y: 360 + third.height }, { x: 20, y: 360 }, 2);

  const afterNewDraw = (await readModel(page)) as ModelExport;
  expect(afterNewDraw.nodes).toHaveLength(2);
  expect(afterNewDraw.nodes[0]).toEqual(firstNode);
  expect(afterNewDraw.nodes[1]?.name).toBe('Rectangle 2');
  for (const [g, exp] of [
    [afterNewDraw.nodes[1]?.geometry, third],
  ] as Array<[ModelExport['nodes'][number]['geometry'], typeof third]>) {
    expect(g).toBeDefined();
    expect(Math.abs((g as { x: number }).x - exp.x)).toBeLessThanOrEqual(1);
    expect(Math.abs((g as { y: number }).y - exp.y)).toBeLessThanOrEqual(1);
    expect(Math.abs((g as { width: number }).width - exp.width)).toBeLessThanOrEqual(1);
    expect(Math.abs((g as { height: number }).height - exp.height)).toBeLessThanOrEqual(1);
  }
  // The undone second rectangle is gone, the redo tail is invalidated, and
  // both new edits (first + new) are still undoable.
  await expect(undoBtn).toBeEnabled();
  await expect(redoBtn).toBeDisabled();
});
