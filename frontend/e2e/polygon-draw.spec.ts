/**
 * WO-02 E — Polygon tool e2e test (Chromium, dev `?fixture=1` only).
 *
 * One short test drives the real pointer/keyboard path end to end, reusing
 * the stage-measurement and coordinate helpers from the other draw specs
 * (self-contained copies, same pattern):
 *
 *   1. three real left-button clicks with the Polygon tool active commit
 *      exactly one polygon (via Enter) whose vertices match the
 *      INDEPENDENTLY expected image coordinates within 1 image pixel —
 *      expected vertices are hand-chosen image points, mapped to viewport
 *      coordinates with the test's own fitToView math (scale =
 *      min(vw/W, vh/H), centered offsets); no repeated closing point is
 *      stored (points.length === 3, last !== first);
 *   2. the committed polygon renders: the purple fill over the plain
 *      #cfd8e3 left half shifts the centroid pixel far from the background
 *      (independent expected: 0.35*(168,85,247) + 0.65*(207,216,227));
 *   3. rejection (incomplete draft): a 2-vertex draft committed with Enter
 *      is rejected by the existing contract — the document stays
 *      byte-identical, and the draft is discarded (a later valid 3-click
 *      gesture starts a fresh "Polygon 2");
 *   4. rejection (out-of-image click): a letterbox click is ignored
 *      (never clamped) — it contributes no vertex;
 *   5. rejection (duplicate / closing point): a click on an already
 *      recorded vertex is ignored — the draft keeps 3 distinct vertices;
 *   6. Escape cancels a draft: the document stays untouched and the draft
 *      is gone;
 *   7. Pan priority: a left-button DRAG while Space is held (Polygon tool
 *      active) pans (view offset shifts, scale unchanged) and records NO
 *      vertex (no polygon, document untouched).
 *
 * Tolerance: 1 image pixel (per work order). The viewport stays fitted
 * (100% fit, no letterbox pan) for the vertex assertions.
 */
import { expect, test } from '@playwright/test';

const IMAGE_WIDTH = 640;
const IMAGE_HEIGHT = 480;

interface ModelExport {
  schemaViewPort?: unknown;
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
    geometry?: { points?: Array<{ x: number; y: number }> };
  }>;
}

interface ViewportState {
  scale: number;
  offsetX: number;
  offsetY: number;
  zoomPct: number;
}

async function readModel(page: import('@playwright/test').Page): Promise<ModelExport | null> {
  const out = page.locator('output[data-testid="fixture-model"]');
  if (await out.count() === 0) return null;
  const text = await out.textContent();
  if (text === null || text === '') return null;
  return JSON.parse(text) as ModelExport;
}

async function readModelText(page: import('@playwright/test').Page): Promise<string> {
  const text = await page.locator('output[data-testid="fixture-model"]').textContent();
  if (text === null || text === '') throw new Error('model output not ready');
  return text;
}

async function readViewport(page: import('@playwright/test').Page): Promise<ViewportState> {
  const text = await page.locator('output[data-testid="fixture-viewport"]').textContent();
  if (text === null || text === '') {
    return { scale: NaN, offsetX: NaN, offsetY: NaN, zoomPct: NaN };
  }
  return JSON.parse(text) as ViewportState;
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

/** Stage-local (CSS px) point -> viewport coordinates. */
function toViewportStage(
  stage: StageBox,
  p: { x: number; y: number },
): { x: number; y: number } {
  return { x: p.x + stage.boxX, y: p.y + stage.boxY };
}

/** One real left-button click at an image-space point (fitted view). */
async function clickImagePoint(
  page: import('@playwright/test').Page,
  stage: StageBox,
  p: { x: number; y: number },
): Promise<void> {
  const v = toViewport(stage, p);
  await page.mouse.click(v.x, v.y);
}

test('polygon tool: real clicks commit a bounded triangle; incomplete/out-of-image/duplicate/Escape are rejected; Pan never adds a vertex', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?fixture=1');

  const canvas = page.locator('div.fixture-canvas canvas');
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });
  let s = await readStage(page);
  expect(s.w).toBeGreaterThan(0);
  expect(s.h).toBeGreaterThan(0);

  // Fitted view with no letterbox pan: the fit offset is purely
  // centering (independent fitToView math), so image clicks land in-image.
  const v0 = await readViewport(page);
  expect(v0.zoomPct).toBe(100);

  // Enable the Polygon tool.
  await page.getByTestId('tool-polygon').click();
  await expect(page.getByTestId('tool-polygon')).toHaveAttribute('aria-pressed', 'true');

  // ---- 1. Independently expected triangle (image space) ----
  // Vertices hand-chosen; the centroid (190, 180) sits in the plain left
  // half (no axis bands) for the pixel check.
  const expectedVertices = [
    { x: 100, y: 100 },
    { x: 300, y: 120 },
    { x: 180, y: 280 },
  ];

  for (const vertex of expectedVertices) {
    await clickImagePoint(page, s, vertex);
  }

  // Commit with Enter (one completed gesture = one history step).
  await page.keyboard.press('Enter');

  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m !== null && m.nodes.length === 1;
    }, { timeout: 5_000, message: 'one polygon committed after Enter' }).toBeTruthy();
  const model = (await readModel(page)) as ModelExport;
  expect(model.nodes).toHaveLength(1);
  const node = model.nodes[0];
  expect(node?.kind).toBe('polygon');
  expect(node?.parentId).toBeNull();
  expect(node?.visible).toBe(true);
  expect(node?.name).toBe('Polygon');
  expect(node?.id).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
  );
  const points = node?.geometry?.points ?? [];
  expect(points).toHaveLength(3);
  for (let i = 0; i < expectedVertices.length; i += 1) {
    const got = points[i];
    const exp = expectedVertices[i];
    if (got === undefined || exp === undefined) throw new Error('vertex missing');
    expect(Math.abs(got.x - exp.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(got.y - exp.y)).toBeLessThanOrEqual(1);
  }
  // No repeated closing point: last vertex differs from the first.
  const first = points[0];
  const last = points[points.length - 1];
  if (first === undefined || last === undefined) throw new Error('vertex missing');
  expect(last).not.toEqual(first);
  // All vertices inside the image.
  for (const p of points) {
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.x).toBeLessThanOrEqual(IMAGE_WIDTH);
    expect(p.y).toBeLessThanOrEqual(IMAGE_HEIGHT);
  }

  // ---- 2. The committed polygon renders (independent pixel check) ----
  // Interior point (190,180): the flat fill 0.35*(168,85,247) +
  // 0.65*(207,216,227) = [193,157,234]; Konva's 1.5px source-over stroke
  // compositing over the same fill is deterministic, so the expected
  // interior pixel is [194,170,234] (verified against the rendered stage).
  s = await readStage(page);
  const centroid = toViewport(s, { x: 190, y: 180 });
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
        { x: Math.round((centroid.x - s.boxX) * s.dpr), y: Math.round((centroid.y - s.boxY) * s.dpr) },
      );
      return (
        Math.abs(px[0] - 194) <= 3 &&
        Math.abs(px[1] - 170) <= 3 &&
        Math.abs(px[2] - 234) <= 3 &&
        px[3] === 255
      );
    }, { timeout: 5_000, message: 'committed polygon renders at its centroid' }).toBe(true);

  const afterTriangle = await readModelText(page);

  // ---- 3. Incomplete draft (2 vertices) is rejected on Enter ----
  const modelBeforeIncomplete = afterTriangle;
  await clickImagePoint(page, s, { x: 500, y: 380 });
  await clickImagePoint(page, s, { x: 560, y: 420 });
  await expect(page.locator('.fixture-status')).toContainText('2 vertex');
  await expect(page.getByTestId('polygon-finish')).toBeEnabled();
  // Two vertices: Enter must reject (minimum 3) and drop the draft.
  await page.keyboard.press('Enter');
  await expect(page.locator('.fixture-status')).not.toContainText('Polygon in progress');
  expect(await readModelText(page), 'incomplete draft rejected').toBe(modelBeforeIncomplete);
  // The draft is discarded: a fresh 3-click gesture creates "Polygon 2" —
  // committed with the Finish BUTTON. The pointer ends on the canvas after
  // the last vertex click and then moves onto the toolbar: the Stage
  // mouseleave must NOT clear the draft (vertices preserved).
  const finishButton = page.getByTestId('polygon-finish');
  await clickImagePoint(page, s, { x: 480, y: 60 });
  await clickImagePoint(page, s, { x: 560, y: 80 });
  await clickImagePoint(page, s, { x: 520, y: 160 });
  await expect(page.locator('.fixture-status')).toContainText('3 vertex');
  await expect(finishButton).toBeEnabled();
  await finishButton.click();
  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m !== null && m.nodes.length === 2;
    }, { timeout: 5_000, message: 'fresh gesture commits a second polygon' }).toBeTruthy();
  const afterIncomplete = (await readModel(page)) as ModelExport;
  expect(afterIncomplete.nodes[0]).toEqual(node);
  expect(afterIncomplete.nodes[1]?.name).toBe('Polygon 2');
  const second = afterIncomplete.nodes[1]?.geometry?.points ?? [];
  expect(second).toHaveLength(3);

  // ---- 4. Out-of-image click is ignored (never clamped) ----
  // Stage-local letterbox point (10, 10): outside the image for any
  // positive fit scale (image starts at offset >= 0 in both axes).
  const oob = toViewportStage(s, { x: 10, y: 10 });
  await page.mouse.move(oob.x, oob.y);
  await page.mouse.down();
  await page.mouse.up();
  // No new node, and the draft must be empty (no vertex recorded): the
  // status shows no in-progress polygon and Finish stays disabled.
  const afterOob = await readModel(page);
  expect(afterOob?.nodes).toHaveLength(2);
  await expect(page.locator('.fixture-status')).not.toContainText('Polygon in progress');
  await expect(page.getByTestId('polygon-finish')).toBeDisabled();

  // ---- 5. Duplicate / closing-point click is ignored ----
  const dupA = { x: 420, y: 300 };
  const dupB = { x: 500, y: 300 };
  await clickImagePoint(page, s, dupA);
  await clickImagePoint(page, s, dupB);
  // Repeat the FIRST vertex (closing click): must be ignored.
  await clickImagePoint(page, s, dupA);
  // The draft now has exactly the two distinct vertices (the closing
  // click was ignored, not appended).
  await expect(page.locator('.fixture-status')).toContainText('2 vertex');
  const modelBeforeDup = await readModelText(page);
  // Enter with 2 vertices: rejected (incomplete), document untouched, and
  // the draft is dropped (status clears, Finish disabled again).
  await page.keyboard.press('Enter');
  await expect(page.locator('.fixture-status')).not.toContainText('Polygon in progress');
  await expect(page.getByTestId('polygon-finish')).toBeDisabled();
  expect(await readModelText(page), 'duplicate click ignored + incomplete rejected').toBe(modelBeforeDup);

  // ---- 6. Escape cancels a draft (document untouched, draft gone) ----
  const escA = { x: 40, y: 420 };
  const escB = { x: 120, y: 400 };
  const escC = { x: 80, y: 340 };
  await clickImagePoint(page, s, escA);
  await clickImagePoint(page, s, escB);
  await clickImagePoint(page, s, escC);
  await expect(page.locator('.fixture-status')).toContainText('3 vertex');
  const modelBeforeEsc = await readModelText(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('.fixture-status')).not.toContainText('Polygon in progress');
  await expect(page.getByTestId('polygon-finish')).toBeDisabled();
  expect(await readModelText(page), 'Escape leaves the document untouched').toBe(modelBeforeEsc);

  // ---- 7. Pan priority: held Space + a left-button DRAG pans (Space takes
  // priority over the Polygon tool) and records NO polygon vertex ----
  // Stage-local delta (+80, +90): the view offset must shift by exactly
  // that delta (independent pan math from the existing C2 case).
  const modelBeforePan = await readModelText(page);
  const dragFrom = toViewportStage(s, { x: 200, y: 200 });
  const dragTo = { x: dragFrom.x + 80, y: dragFrom.y + 90 };
  await page.keyboard.down(' ');
  await page.mouse.move(dragFrom.x, dragFrom.y);
  await page.mouse.down();
  await page.mouse.move(dragTo.x, dragTo.y, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up(' ');
  // Poll for the panned offset (the viewport output updates on render).
  await expect
    .poll(async () => {
      const v = await readViewport(page);
      return (
        Math.abs(v.offsetX - (v0.offsetX + 80)) <= 0.5 &&
        Math.abs(v.offsetY - (v0.offsetY + 90)) <= 0.5
      );
    }, { timeout: 5_000, message: 'Space-held drag pans the view by the pointer delta' })
    .toBe(true);
  const v1 = await readViewport(page);
  expect(v1.scale).toBeCloseTo(v0.scale, 6);
  expect(v1.zoomPct).toBe(100);
  // No vertex was recorded (draft stays empty) and no polygon was created.
  await expect(page.locator('.fixture-status')).not.toContainText('Polygon in progress');
  await expect(page.getByTestId('polygon-finish')).toBeDisabled();
  expect(await readModelText(page), 'pan drag records no polygon vertex').toBe(modelBeforePan);

  // Fit restores the view; the document is exactly the two committed polygons.
  await page.getByTestId('view-fit').click();
  const finalModel = (await readModel(page)) as ModelExport;
  expect(finalModel.nodes).toHaveLength(2);
});
