/**
 * WO-02 C2 — Pan toolbar tool + held-Space temporary Pan (Chromium, dev
 * `?fixture=1` only).
 *
 * One short case drives real pointer/keyboard input and observes the view
 * exclusively through the read-only dev viewport output
 * (`<output data-testid="fixture-viewport">`) and the document through the
 * read-only model output — no app-internal state:
 *
 *   1. Pan tool: two left-button drags with independently known stage-local
 *      pointer deltas (dx1,dy1) and (dx2,dy2) each shift ONLY the view
 *      offset by the same delta (offsetX/Y += dx,dy) while the scale stays
 *      unchanged (100% fit) and the document stays byte-identical — two
 *      independent offset deltas;
 *   2. held Space while the Rectangle tool is active: a left-button drag
 *      pans (independent offset delta, scale unchanged) and creates NO
 *      rectangle (rectangle creation suppressed while panning);
 *   3. releasing Space (keyup) clears the temporary Pan: a subsequent
 *      left-button drag with the Rectangle tool active commits exactly one
 *      rectangle — the Rectangle tool works again after Space is released;
 *   4. browser resize with a nonempty document: the stage is refitted to
 *      the new wrapper size (independent fitToView scale/offsets over the
 *      actual new stage size) and the read-only document output stays
 *      byte-identical — a viewport change never mutates the document.
 *
 * Fit and wheel zoom are unaffected by panning: the viewport offsets are
 * asserted against the test's own arithmetic on the observed state, so the
 * existing C1 zoom/Fit behaviour is preserved by this case's scale checks.
 */
import { expect, test } from '@playwright/test';

const IMAGE_WIDTH = 640;
const IMAGE_HEIGHT = 480;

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

/** Poll until the viewport output satisfies `predicate`. */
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

/**
 * Left-button drag from stage-local (x1,y1) to stage-local (x2,y2) with
 * real pointer input (viewport coordinates = stage-local + canvas origin).
 */
async function dragStage(
  page: import('@playwright/test').Page,
  origin: { x: number; y: number },
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x + origin.x, from.y + origin.y);
  await page.mouse.down();
  await page.mouse.move(to.x + origin.x, to.y + origin.y, { steps: 6 });
  await page.mouse.up();
}

test('Pan tool and held-Space Pan shift only the view offset; Space release restores Rectangle drawing', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto('/?fixture=1');
  const canvas = page.locator('div.fixture-canvas canvas');
  await canvas.waitFor({ state: 'visible', timeout: 15_000 });

  const box = await readStageBox(page);
  const modelBefore = await readModelText(page);
  expect(JSON.parse(modelBefore)).toMatchObject({ nodes: [] });

  // ---- Initial fitted view: 100%, independent fitToView math ----
  const fitScale = Math.min(box.w / IMAGE_WIDTH, box.h / IMAGE_HEIGHT);
  const fitOffsetX = (box.w - IMAGE_WIDTH * fitScale) / 2;
  const fitOffsetY = (box.h - IMAGE_HEIGHT * fitScale) / 2;
  const v0 = await waitForViewport(page, (v) => v.zoomPct === 100, 'initial fitted view');
  expect(v0.scale).toBeCloseTo(fitScale, 6);
  expect(v0.offsetX).toBeCloseTo(fitOffsetX, 6);
  expect(v0.offsetY).toBeCloseTo(fitOffsetY, 6);

  const PAN_TOL = 0.5; // CSS px: pointer-event rounding only.

  // ---- 1. Pan tool: two independent offset deltas, scale + doc unchanged ----
  await page.getByTestId('tool-pan').click();
  await expect(page.getByTestId('tool-pan')).toHaveAttribute('aria-pressed', 'true');

  // Drag 1: stage-local delta (dx1, dy1) = (+120, -40), inside the stage.
  const d1 = { x: 120, y: -40 };
  const from1 = { x: 80, y: 200 };
  await dragStage(page, { x: box.x, y: box.y }, from1, { x: from1.x + d1.x, y: from1.y + d1.y });
  const p1 = await waitForViewport(
    page,
    (v) => Math.abs(v.offsetX - (fitOffsetX + d1.x)) < 1 && Math.abs(v.offsetY - (fitOffsetY + d1.y)) < 1,
    'Pan drag 1 shifts the offset by the pointer delta',
  );
  expect(Math.abs(p1.offsetX - (v0.offsetX + d1.x))).toBeLessThanOrEqual(PAN_TOL);
  expect(Math.abs(p1.offsetY - (v0.offsetY + d1.y))).toBeLessThanOrEqual(PAN_TOL);
  expect(p1.scale).toBeCloseTo(v0.scale, 6);
  expect(p1.zoomPct).toBe(100);

  // Drag 2: a different stage-local delta (dx2, dy2) = (-70, +90),
  // composed on the post-drag-1 view (independent offset delta).
  const d2 = { x: -70, y: 90 };
  const from2 = { x: 150, y: 160 };
  await dragStage(page, { x: box.x, y: box.y }, from2, { x: from2.x + d2.x, y: from2.y + d2.y });
  const p2 = await waitForViewport(
    page,
    (v) =>
      Math.abs(v.offsetX - (fitOffsetX + d1.x + d2.x)) < 1 &&
      Math.abs(v.offsetY - (fitOffsetY + d1.y + d2.y)) < 1,
    'Pan drag 2 composes an independent offset delta',
  );
  expect(Math.abs(p2.offsetX - (v0.offsetX + d1.x + d2.x))).toBeLessThanOrEqual(PAN_TOL);
  expect(Math.abs(p2.offsetY - (v0.offsetY + d1.y + d2.y))).toBeLessThanOrEqual(PAN_TOL);
  expect(p2.scale).toBeCloseTo(v0.scale, 6);
  expect(p2.zoomPct).toBe(100);
  expect(await readModelText(page), 'document unchanged by pan drags').toBe(modelBefore);

  // Fit still works while panning is available: back to the fitted view.
  await page.getByTestId('view-fit').click();
  const vFit = await waitForViewport(page, (v) => v.zoomPct === 100, 'Fit after panning');
  expect(vFit.offsetX).toBeCloseTo(fitOffsetX, 6);
  expect(vFit.offsetY).toBeCloseTo(fitOffsetY, 6);

  // ---- 2. Rectangle tool active + Space held: drag pans, no rectangle ----
  await page.getByTestId('tool-rectangle').click();
  await expect(page.getByTestId('tool-rectangle')).toHaveAttribute('aria-pressed', 'true');

  const d3 = { x: -60, y: 45 };
  const from3 = { x: 300, y: 250 };
  await page.keyboard.down(' ');
  await dragStage(page, { x: box.x, y: box.y }, from3, { x: from3.x + d3.x, y: from3.y + d3.y });
  await page.keyboard.up(' ');
  const p3 = await waitForViewport(
    page,
    (v) =>
      Math.abs(v.offsetX - (fitOffsetX + d3.x)) < 1 &&
      Math.abs(v.offsetY - (fitOffsetY + d3.y)) < 1,
    'held-Space drag pans from any tool',
  );
  expect(Math.abs(p3.offsetX - (fitOffsetX + d3.x))).toBeLessThanOrEqual(PAN_TOL);
  expect(Math.abs(p3.offsetY - (fitOffsetY + d3.y))).toBeLessThanOrEqual(PAN_TOL);
  expect(p3.scale).toBeCloseTo(fitScale, 6);
  // Rectangle creation is suppressed while panning: document still empty.
  const afterSpacePan = await readModelText(page);
  expect(afterSpacePan, 'no rectangle while panning with Space held').toBe(modelBefore);

  // ---- 3. Space released: Rectangle tool works again ----
  const d4 = { x: 100, y: 80 };
  const from4 = { x: 50, y: 40 };
  await dragStage(page, { x: box.x, y: box.y }, from4, { x: from4.x + d4.x, y: from4.y + d4.y });
  await expect
    .poll(async () => {
      const m = JSON.parse(await readModelText(page)) as { nodes: unknown[] };
      return m.nodes.length;
    }, { timeout: 5_000, message: 'one rectangle committed after releasing Space' })
    .toBe(1);
  const modelAfter = JSON.parse(await readModelText(page)) as {
    nodes: Array<{ name: string; visible: boolean; parentId: null; kind: string }>;
  };
  expect(modelAfter.nodes).toHaveLength(1);
  expect(modelAfter.nodes[0]?.kind).toBe('rectangle');
  expect(modelAfter.nodes[0]?.name).toBe('Rectangle');
  expect(modelAfter.nodes[0]?.visible).toBe(true);
  expect(modelAfter.nodes[0]?.parentId).toBeNull();
  // The pan offset from the Space drag persists (viewport state survives);
  // the document carries only the new rectangle.
  expect(await readViewport(page)).toMatchObject({ zoomPct: 100 });
  expect(Math.abs((await readViewport(page)).offsetX - (fitOffsetX + d3.x))).toBeLessThanOrEqual(PAN_TOL);

  // ---- 4. Browser resize refits the nonempty document without touching it ----
  // The document now has exactly one committed rectangle. Save its observed
  // text, resize the browser, wait for the actual fitted stage size, then
  // check the native document is byte-identical (viewport state is
  // transient; the model is the only source of committed state).
  const modelCommitted = await readModelText(page);
  expect(JSON.parse(modelCommitted), 'a rectangle is committed before the resize').toMatchObject({
    nodes: [{ kind: 'rectangle' }],
  });

  const RESIZED = { width: 1400, height: 760 };
  await page.setViewportSize(RESIZED);

  // `setViewportSize` resolves before the app's ResizeObserver delivery and
  // React commit, so the Stage must not be sampled immediately. Wait until
  // the wrapper client dimensions settle at the resized values AND the
  // actual Konva Stage (observed through its canvas backing store:
  // bufferWidth/Height = CSS size * pixelRatio, pixelRatio = 1 here)
  // tracks the wrapper content box.
  const RESIZE_TOL = 1; // CSS px
  const expectedWrapW = Math.min(RESIZED.width, 1280) - 2; // 1px border each side
  const expectedWrapH = Math.max(RESIZED.height * 0.7, 240) - 2; // 70vh, min 240px

  await expect
    .poll(
      async () => {
        const { clientW, clientH, stageW, stageH } = await page
          .locator('div.fixture-canvas')
          .evaluate((el) => {
            const canvas = el.querySelector('canvas');
            if (!(canvas instanceof HTMLCanvasElement)) {
              throw new Error('stage canvas not found');
            }
            const pr = window.devicePixelRatio || 1;
            return {
              clientW: el.clientWidth,
              clientH: el.clientHeight,
              stageW: canvas.width / pr,
              stageH: canvas.height / pr,
            };
          });
        return (
          Math.abs(clientW - expectedWrapW) <= RESIZE_TOL &&
          Math.abs(clientH - expectedWrapH) <= RESIZE_TOL &&
          Math.abs(stageW - clientW) <= RESIZE_TOL &&
          Math.abs(stageH - clientH) <= RESIZE_TOL
        );
      },
      { timeout: 5_000, message: 'stage follows the resized wrapper' },
    )
    .toBe(true);

  const box1 = await readStageBox(page);
  const fit1Scale = Math.min(box1.w / IMAGE_WIDTH, box1.h / IMAGE_HEIGHT);
  const fit1OffsetX = (box1.w - IMAGE_WIDTH * fit1Scale) / 2;
  const fit1OffsetY = (box1.h - IMAGE_HEIGHT * fit1Scale) / 2;
  const vResize = await waitForViewport(
    page,
    (v) =>
      v.zoomPct === 100 &&
      Math.abs(v.scale - fit1Scale) < 1e-6 &&
      Math.abs(v.offsetX - fit1OffsetX) < 1e-6 &&
      Math.abs(v.offsetY - fit1OffsetY) < 1e-6,
    'browser resize refits the stage to the new wrapper size',
  );
  expect(vResize.scale).toBeCloseTo(fit1Scale, 6);
  expect(vResize.offsetX).toBeCloseTo(fit1OffsetX, 6);
  expect(vResize.offsetY).toBeCloseTo(fit1OffsetY, 6);
  expect(vResize.scale, 'the refit must actually change the fitted scale').not.toBeCloseTo(v0.scale, 6);
  expect(await readModelText(page), 'document stays byte-identical across the resize').toBe(modelCommitted);
});
