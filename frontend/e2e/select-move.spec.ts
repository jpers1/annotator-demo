/**
 * WO-02 G — Move-selected-shape e2e test (Chromium, dev `?fixture=1` only).
 *
 * One focused test drives the real pointer path for moving a single
 * selected shape in Select mode, for each shape kind, at a NON-1 zoom:
 *
 *   1. a rectangle, a circle and a polygon are committed at known positions
 *      (real draw gestures — Rectangle drag, Circle drag, Polygon clicks);
 *   2. the view is zoomed to a non-1 scale via the wheel;
 *   3. each shape is selected (real pointer click) and then moved by a real
 *      left-button drag of a known stage-local delta. Konva's native drag
 *      gives the transient preview and, on pointer-up, the app commits
 *      exactly one `moveShape` (one history step). The expected image-space
 *      translation is the stage-local drag delta divided by the current
 *      scale; every shape's committed geometry is checked against that
 *      independent expectation within 1 image pixel (rect x/y, circle
 *      cx/cy, every polygon vertex);
 *   4. the three moves add exactly THREE undo entries — three Undos restore
 *      the pre-move byte-identical document, and one Redo restores the last
 *      move only;
 *   5. a rejected move (dragging the circle past the right image edge) is
 *      NOT committed: the document stays byte-identical and a short status
 *      is shown.
 *
 * Helpers are self-contained, matching the other draw specs (measured stage
 * box + fitToView math + the hidden read-only `data-testid="fixture-model"`
 * and `fixture-viewport` outputs). Tolerance: 1 image pixel.
 */
import { expect, test } from '@playwright/test';

const IMAGE_WIDTH = 640;
const IMAGE_HEIGHT = 480;

type Geometry =
  | { x: number; y: number; width: number; height: number }
  | { cx: number; cy: number; radius: number }
  | { points: Array<{ x: number; y: number }> };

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
    geometry?: Geometry;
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
 * Image-space point -> viewport (page.mouse) coordinates under the CURRENT
 * view transform (read from the read-only viewport output; the view is
 * transient viewport state, never in the model). This is the inverse of the
 * app's `screenToImage` mapping: screen = image * scale + offset, where the
 * offset already includes the canvas box origin.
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

/** Select a committed shape by clicking an interior image-space point. */
async function selectAt(
  page: import('@playwright/test').Page,
  vp: Viewport,
  stage: StageBox,
  p: { x: number; y: number },
): Promise<void> {
  await clickViewport(page, toViewport(vp, stage, p));
}

/**
 * Move the selected shape with a real drag from an image-space grab point to
 * an image-space release point. The expected image-space translation is the
 * difference between the two image points (Konva's native drag moves the
 * node exactly that far in its local, parent-group space). Returns the
 * expected translation.
 */
async function moveSelected(
  page: import('@playwright/test').Page,
  vp: Viewport,
  stage: StageBox,
  fromImage: { x: number; y: number },
  toImage: { x: number; y: number },
): Promise<{ dx: number; dy: number }> {
  const a = toViewport(vp, stage, fromImage);
  const b = toViewport(vp, stage, toImage);
  await dragViewport(page, a, b);
  return { dx: toImage.x - fromImage.x, dy: toImage.y - fromImage.y };
}

/** Wait until the status line names the given selected shape. */
async function expectSelected(
  page: import('@playwright/test').Page,
  name: string,
): Promise<void> {
  await expect
    .poll(async () => (await page.locator('.fixture-status').textContent()) ?? '', {
      message: `status names "${name}" as selected`,
    })
    .toContain(`Selected: ${name}`);
}

test('select move: one selected shape per kind at a non-1 scale, one undo each, rejected move is byte-identical', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?fixture=1');
  const canvas = page.locator('div.fixture-canvas canvas');
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });

  // Fit transform from the measured stage (independent fitToView math).
  const s = await readStage(page);
  expect(s.w).toBeGreaterThan(0);
  const fitScale = Math.min(s.w / IMAGE_WIDTH, s.h / IMAGE_HEIGHT);
  const fit = {
    scale: fitScale,
    offsetX: (s.w - IMAGE_WIDTH * fitScale) / 2,
    offsetY: (s.h - IMAGE_HEIGHT * fitScale) / 2,
    zoomPct: 100,
  };

  // --- 1) commit a rectangle, a circle and a polygon at known positions ---
  const tri = [
    { x: 320, y: 120 },
    { x: 380, y: 160 },
    { x: 330, y: 180 },
  ];
  await page.getByTestId('tool-rectangle').click();
  await dragViewport(
    page,
    toViewport(fit, s, { x: 100, y: 100 }),
    toViewport(fit, s, { x: 200, y: 180 }),
  ); // rect x=100 y=100 w=100 h=80

  await page.getByTestId('tool-circle').click();
  await dragViewport(
    page,
    toViewport(fit, s, { x: 320, y: 240 }),
    toViewport(fit, s, { x: 360, y: 240 }),
  ); // circle center (320,240) r=40

  await page.getByTestId('tool-polygon').click();
  for (const v of tri) {
    await clickViewport(page, toViewport(fit, s, v));
  }
  await page.keyboard.press('Enter');

  await expect
    .poll(async () => {
      const m = await readModel(page);
      return m === null ? 0 : m.nodes.length;
    }, { timeout: 5_000, message: 'three shapes committed' })
    .toBe(3);

  const baseline = (await readModel(page))!;
  const preMoveText = await readModelText(page);
  const rectId = baseline.nodes.find((n) => n.kind === 'rectangle')!.id;
  const circId = baseline.nodes.find((n) => n.kind === 'circle')!.id;
  const polyId = baseline.nodes.find((n) => n.kind === 'polygon')!.id;

  // --- 2) zoom to a NON-1 scale via the wheel ---
  // Wheel over the left letterbox: the image point under the cursor is
  // (0, H/2) (x<0 is outside the image). Two notches-in zoom the view in.
  await page.mouse.move(s.boxX + 10, s.boxY + s.h / 2);
  await page.mouse.wheel(0, -100);
  await page.mouse.wheel(0, -100);
  // Wait for the wheel zoom to settle and be reflected in the view output.
  await expect
    .poll(async () => (await readViewport(page))?.scale, {
      timeout: 5_000,
      message: 'view reflects the wheel zoom (a non-1 scale)',
    })
    .toBeGreaterThan(fitScale * 1.2);
  const vp = (await readViewport(page))!;
  expect(vp).not.toBeNull();

  // --- 3) move each selected shape by a known stage-local delta ---

  await page.getByTestId('tool-select').click();

  // Rectangle: select at its interior (150,140) and drag.
  await selectAt(page, vp, s, { x: 150, y: 140 });
  await expectSelected(page, 'Rectangle');
  const rectMove = await moveSelected(page, vp, s, { x: 150, y: 140 }, { x: 240, y: 200 });

  // Circle: select at its center (320,240) and drag.
  await selectAt(page, vp, s, { x: 320, y: 240 });
  await expectSelected(page, 'Circle');
  const circMove = await moveSelected(page, vp, s, { x: 320, y: 240 }, { x: 260, y: 310 });

  // Polygon: select at its interior (~343,153, safely inside the triangle)
  // and drag — not on an antialiased vertex edge.
  await selectAt(page, vp, s, { x: 343, y: 153 });
  await expectSelected(page, 'Polygon');
  const polyMove = await moveSelected(page, vp, s, { x: 343, y: 153 }, { x: 423, y: 113 });

  // Wait until all three committed moves are reflected in the model.
  await expect
    .poll(async () => {
      const m = await readModel(page);
      if (m === null) return false;
      const r = m.nodes.find((n) => n.id === rectId);
      const c = m.nodes.find((n) => n.id === circId);
      const p = m.nodes.find((n) => n.id === polyId);
      const rg = r?.geometry as { x?: number };
      const cg = c?.geometry as { cx?: number };
      const pg = p?.geometry as { points?: Array<{ x?: number }> };
      return (
        rg?.x !== undefined &&
        cg?.cx !== undefined &&
        pg?.points?.[0]?.x !== undefined &&
        Math.abs(rg.x - (100 + rectMove.dx)) <= 1 &&
        Math.abs(cg.cx - (320 + circMove.dx)) <= 1 &&
        Math.abs(pg.points[0].x - (320 + polyMove.dx)) <= 1
      );
    }, { timeout: 5_000, message: 'all three moves committed' })
    .toBe(true);

  // Verify the full independent image-space translation for all three kinds.
  const moved = (await readModel(page))!;
  {
    const g = moved.nodes.find((n) => n.id === rectId)!.geometry as {
      x: number; y: number; width: number; height: number;
    };
    expect(Math.abs(g.x - (100 + rectMove.dx))).toBeLessThanOrEqual(1);
    expect(Math.abs(g.y - (100 + rectMove.dy))).toBeLessThanOrEqual(1);
    expect(Math.abs(g.width - 100)).toBeLessThanOrEqual(1);
    expect(Math.abs(g.height - 80)).toBeLessThanOrEqual(1);
  }
  {
    const g = moved.nodes.find((n) => n.id === circId)!.geometry as {
      cx: number; cy: number; radius: number;
    };
    expect(Math.abs(g.cx - (320 + circMove.dx))).toBeLessThanOrEqual(1);
    expect(Math.abs(g.cy - (240 + circMove.dy))).toBeLessThanOrEqual(1);
    expect(Math.abs(g.radius - 40)).toBeLessThanOrEqual(1);
  }
  {
    const g = moved.nodes.find((n) => n.id === polyId)!.geometry as {
      points: Array<{ x: number; y: number }>;
    };
    tri.forEach((v, i) => {
      const pt = g.points[i];
      if (pt === undefined) throw new Error(`polygon point ${i} missing`);
      expect(Math.abs(pt.x - (v.x + polyMove.dx))).toBeLessThanOrEqual(1);
      expect(Math.abs(pt.y - (v.y + polyMove.dy))).toBeLessThanOrEqual(1);
    });
  }

  // --- 4) the three moves added exactly THREE undo entries ---
  // Undoing the three moves restores the pre-move document exactly.
  for (let i = 0; i < 3; i += 1) {
    await page.getByTestId('history-undo').click();
  }
  await expect
    .poll(async () => (await readModelText(page)) === preMoveText, {
      timeout: 5_000,
      message: 'three Undos restore the pre-move document exactly',
    })
    .toBe(true);

  // The three moves are the most recent history entries (after the three
  // creates), so three Undos leave the three create entries behind and the
  // REDO tail is the three moves in commit order: the FIRST Redo restores the
  // FIRST move (the rectangle) only, while the circle and polygon (later
  // moves) remain undone and back at their original positions.
  await page.getByTestId('history-redo').click();
  const afterRedo = (await readModel(page))!;
  const redoRect = afterRedo.nodes.find((n) => n.id === rectId)!;
  const redoRectG = redoRect.geometry as { x: number };
  expect(Math.abs(redoRectG.x - (100 + rectMove.dx))).toBeLessThanOrEqual(1);
  const redoCirc = afterRedo.nodes.find((n) => n.id === circId)!;
  expect(Math.abs((redoCirc.geometry as { cx: number }).cx - 320)).toBeLessThanOrEqual(1);
  const redoPoly = afterRedo.nodes.find((n) => n.id === polyId)!;
  const redoPolyPt = (redoPoly.geometry as { points: Array<{ x: number }> }).points[0];
  if (redoPolyPt === undefined) throw new Error('polygon point missing after redo');
  expect(Math.abs(redoPolyPt.x - 320)).toBeLessThanOrEqual(1);

  // --- 5) a rejected move leaves the document byte-identical ---
  // Select the circle (center 320, r=40) and drag its center to image x=620:
  // 620 + 40 = 660 > 640, so `moveShape` is rejected wholesale. The release
  // point is mapped through imageToViewport (it stays on the visible canvas
  // at the current zoom), so the gesture is a real in-canvas drag.
  await page.getByTestId('tool-select').click();
  await selectAt(page, vp, s, { x: 320, y: 240 });
  await expectSelected(page, 'Circle');
  const circleModelText = await readModelText(page);
  await moveSelected(page, vp, s, { x: 320, y: 240 }, { x: 620, y: 240 });

  // A short status is shown for the rejected move.
  await expect
    .poll(async () => (await page.locator('.fixture-status').textContent()) ?? '', {
      timeout: 5_000,
      message: 'rejected move shows a short status',
    })
    .toContain('Move rejected');
  // The document is byte-identical (the rejected move was never committed).
  expect(await readModelText(page)).toBe(circleModelText);
});
