/**
 * WO-02 F — Select tool e2e test (Chromium, dev `?fixture=1` only).
 *
 * One short test drives the real pointer path end to end (self-contained
 * stage-measurement + coordinate helpers, same pattern as the other draw
 * specs):
 *
 *   1. a rectangle is committed first (Rectangle tool, real drag) at a
 *      known position, then a circle is committed (Circle tool, real drag)
 *      OVERLAPPING the rectangle; the circle is LATER in document order
 *      (appended second), so it is topmost in the overlap region;
 *   2. with the Select tool active, a real pointer click in the
 *      RECTANGLE-ONLY region selects the rectangle (status names it) — the
 *      circle is still selected from its own draw (step 1), so this proves
 *      a re-selection on a different shape;
 *   3. a real pointer click in the OVERLAP region selects the LATER shape
 *      (the circle) — the overlapping hit is the topmost/later shape, and
 *      the document is byte-identical across both selection changes;
 *   4. a real pointer click on the background (letterbox) clears the
 *      selection — status has no "Selected", document still byte-identical;
 *   5. a fresh rectangle committed with the Rectangle tool selects itself
 *      on completion (status names it immediately after pointer up), and
 *      the document contains exactly the three expected nodes;
 *   6. Undo removes the selected (new) rectangle: the selection is cleared
 *      (no "Selected" in status, document back to 2 nodes); Redo restores
 *      it: the shape is back in the document.
 *
 * The document is observed through the hidden read-only fixture model
 * output and must stay byte-identical across every selection change (the
 * selection is transient viewport state, absent from the model line).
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
  }>;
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

/** Image-space point -> viewport (page.mouse) coordinates under the current fit. */
function toViewport(
  stage: StageBox,
  p: { x: number; y: number },
): { x: number; y: number } {
  const scale = Math.min(stage.w / IMAGE_WIDTH, stage.h / IMAGE_HEIGHT);
  const offsetX = (stage.w - IMAGE_WIDTH * scale) / 2;
  const offsetY = (stage.h - IMAGE_HEIGHT * scale) / 2;
  return { x: p.x * scale + offsetX + stage.boxX, y: p.y * scale + offsetY + stage.boxY };
}

/** Real left-button drag from `from` to `to` (image-space endpoints). */
async function drag(page: import('@playwright/test').Page, stage: StageBox, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const a = toViewport(stage, from);
  const b = toViewport(stage, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
}

/** Real left-button click at an image-space point. */
async function click(page: import('@playwright/test').Page, stage: StageBox, p: { x: number; y: number }): Promise<void> {
  const v = toViewport(stage, p);
  await page.mouse.click(v.x, v.y);
}

test('select tool: overlapping rectangle + circle, topmost hit, background clear, document unchanged', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fixture=1');
  const canvas = page.locator('div.fixture-canvas canvas');
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });
  const s = await readStage(page);
  expect(s.w).toBeGreaterThan(0);
  expect(s.h).toBeGreaterThan(0);

  // --- 1) commit a rectangle, then an overlapping circle (circle is later / topmost) ---
  await page.getByTestId('tool-rectangle').click();
  // Rectangle: (100, 100) to (400, 300) in image space.
  await drag(page, s, { x: 400, y: 300 }, { x: 100, y: 100 });
  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m === null ? 0 : m.nodes.length;
    }, { timeout: 5_000, message: 'one rectangle committed' }).toBe(1);

  await page.getByTestId('tool-circle').click();
  // Circle: center (350, 250), radius 100 -> overlaps the rectangle (which spans x 100..400, y 100..300).
  // Drag from center outward to radius 100 in image space (rightward).
  await drag(page, s, { x: 350, y: 250 }, { x: 450, y: 250 });
  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m === null ? 0 : m.nodes.length;
    }, { timeout: 5_000, message: 'one circle committed' }).toBe(2);

  const afterDraw = await readModel(page);
  expect(afterDraw?.nodes).toHaveLength(2);
  const rectNode = afterDraw?.nodes[0];
  const circNode = afterDraw?.nodes[1];
  expect(rectNode?.kind).toBe('rectangle');
  expect(circNode?.kind).toBe('circle');
  expect(rectNode?.name).toBe('Rectangle');
  expect(circNode?.name).toBe('Circle');
  const baselineModel = await readModelText(page);

  // --- 2) Select tool is the default; make sure it is active (click Select button). ---
  await page.getByTestId('tool-select').click();

  // The circle is still selected from its own draw (a new shape selects
  // itself). Click a RECTANGLE-ONLY region first (e.g. (150, 150): inside
  // the rectangle 100..400 x 100..300, outside the circle which spans
  // x 250..450) to re-select the rectangle.
  let status = await page.locator('.fixture-status').textContent();
  expect(status).toContain('Selected: Circle');
  await click(page, s, { x: 150, y: 150 });
  status = await page.locator('.fixture-status').textContent();
  expect(status).toContain('Selected: Rectangle');
  expect(await readModelText(page)).toBe(baselineModel);

  // --- 3) OVERLAP point: inside both the rectangle (100..400 x 100..300)
  // and the circle (center 350,250 r 100 -> x 250..450, y 150..350). Use
  // (350, 250) = circle center, which is inside the rectangle too. The
  // circle is LATER in document order, so Konva's topmost hit is the
  // circle — the overlapping hit must be the later shape.
  await click(page, s, { x: 350, y: 250 });
  status = await page.locator('.fixture-status').textContent();
  expect(status).toContain('Selected: Circle');
  expect(await readModelText(page)).toBe(baselineModel);

  // --- 4) background click (letterbox, far corner of the canvas wrapper) clears selection. ---
  // The letterbox is outside the 640x480 image; click at viewport (boxX+2, boxY+2)
  // which is in the letterbox (top-left of the canvas, before the image starts).
  // Actually the image is fitted and centered; at 1280x900 the canvas is 1280x~630
  // (70vh of 900 = 630) with the 640x480 image scaled to fit: scale = min(1280/640, 630/480) = min(2, 1.3125) = 1.3125;
  // image rendered size = 640*1.3125 x 480*1.3125 = 840 x 630; offsetX = (1280-840)/2 = 220, offsetY = 0.
  // So the letterbox is at viewport x < 220 (relative to canvas) or x > 1060. Click at (10, 10) relative to canvas.
  await page.mouse.click(s.boxX + 10, s.boxY + 10);
  status = await page.locator('.fixture-status').textContent();
  expect(status).not.toContain('Selected');
  expect(await readModelText(page)).toBe(baselineModel);

  // --- 5) a fresh rectangle committed with the Rectangle tool selects itself. ---
  await page.getByTestId('tool-rectangle').click();
  await drag(page, s, { x: 550, y: 420 }, { x: 480, y: 380 });
  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m === null ? 0 : m.nodes.length;
    }, { timeout: 5_000, message: 'third shape committed' }).toBe(3);
  const afterThird = await readModel(page);
  expect(afterThird?.nodes).toHaveLength(3);
  expect(afterThird?.nodes[2]?.kind).toBe('rectangle');
  expect(afterThird?.nodes[2]?.name).toBe('Rectangle 2');
  // The newly committed shape selects itself: status names it.
  status = await page.locator('.fixture-status').textContent();
  expect(status).toContain('Selected: Rectangle 2');

  // --- 6) Undo removes the selected (new) rectangle: the transient
  // selection must be cleared (no "Selected" in status) and the document
  // back to 2 nodes. Redo restores the shape.
  await page.getByTestId('history-undo').click();
  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m === null ? 0 : m.nodes.length;
    }, { timeout: 5_000, message: 'undo restores 2 nodes' }).toBe(2);
  status = await page.locator('.fixture-status').textContent();
  expect(status).not.toContain('Selected');

  await page.getByTestId('history-redo').click();
  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m === null ? 0 : m.nodes.length;
    }, { timeout: 5_000, message: 'redo restores 3 nodes' }).toBe(3);
  const afterRedo = await readModel(page);
  expect(afterRedo?.nodes).toHaveLength(3);
  expect(afterRedo?.nodes[2]?.id).toBe(afterThird?.nodes[2]?.id);
  // The restored shape is NOT re-selected (selection stays cleared).
  status = await page.locator('.fixture-status').textContent();
  expect(status).not.toContain('Selected');
});
