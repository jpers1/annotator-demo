/**
 * WO-02 A2 — Chromium smoke test for the dev-only fitted fixture
 * (`?fixture=1`, DEV build only).
 *
 * Verifies that the real fixture canvas renders the synthetic 640×480 image
 * fitted to the workspace viewport (domain `fitToView`), in two layouts:
 *
 *   - wide 1280×500 viewport       -> side letterbox,
 *   - narrow-tall 500×1200 viewport -> top/bottom letterbox.
 *
 * The Stage is expected to be exactly the fixture wrapper's
 * clientWidth/clientHeight (the Konva stage fills `.fixture-canvas`). After
 * the resize the Stage width must decrease and its height increase. Fit is
 * proven by sampling one pixel 40 CSS px inside the independently expected
 * image edge (opaque #cfd8e3 left half — a distance that provably stays in
 * the plain region, never touching the center stripes) and one 4 CSS px
 * outside it (transparent letterbox), away from the center stripes. Each poll does one
 * `locator.evaluate` reading the wrapper client size plus both samples
 * (single object argument); `expect.poll` covers the initial image decode
 * and the post-resize refit.
 */
import { expect, test } from '@playwright/test';

const IMAGE_WIDTH = 640;
const IMAGE_HEIGHT = 480;
const COLOR_LEFT = { r: 207, g: 216, b: 227 }; // #cfd8e3, left half of fixture

/** Expected RGBA at CSS pixel (x, y) for a wrapper CSS size (fitToView math). */
function expectedAt(w: number, h: number, x: number, y: number) {
  const scale = Math.min(w / IMAGE_WIDTH, h / IMAGE_HEIGHT);
  const offsetX = (w - IMAGE_WIDTH * scale) / 2;
  const offsetY = (h - IMAGE_HEIGHT * scale) / 2;
  const ix = (x - offsetX) / scale;
  const iy = (y - offsetY) / scale;
  if (ix < 0 || iy < 0 || ix >= IMAGE_WIDTH || iy >= IMAGE_HEIGHT) {
    return { r: 0, g: 0, b: 0, a: 0 }; // transparent letterbox
  }
  return { ...COLOR_LEFT, a: 255 };
}

/**
 * Independent edge sample points (CSS px) for a wrapper CSS size. The image
 * edge (left side for the wide layout, top edge for the narrow-tall layout)
 * is computed from fitToView; samples sit 4 px inside / 4 px outside it, in
 * the plain #cfd8e3 region (left half, well above the axis band).
 */
function edgeSamples(w: number, h: number) {
  const scale = Math.min(w / IMAGE_WIDTH, h / IMAGE_HEIGHT);
  const offsetX = (w - IMAGE_WIDTH * scale) / 2;
  const offsetY = (h - IMAGE_HEIGHT * scale) / 2;
  if (w / h > IMAGE_WIDTH / IMAGE_HEIGHT) {
    // Side letterbox: vertical left edge at x = offsetX, sample at y = h/4.
    const y = h / 4;
    // 40 CSS px in: even at minimum legal width (>= 640, letterbox >= 0),
    // this stays inside the plain left half (image-space x < 320).
    return {
      inside: { x: offsetX + 40, y },
      outside: { x: offsetX - 4, y },
    };
  }
  // Top/bottom letterbox: horizontal top edge at y = offsetY, sample at x = w/4.
  const x = w / 4;
  // 40 CSS px in: stays above the horizontal axis band (image-space y < 232).
  return {
    inside: { x, y: offsetY + 40 },
    outside: { x, y: offsetY - 4 },
  };
}

interface StageRead {
  wrapperW: number;
  wrapperH: number;
  stageW: number;
  stageH: number;
  inside: [number, number, number, number];
  outside: [number, number, number, number];
}

/**
 * One evaluate: wrapper client size, Stage backing size (converted to CSS px
 * via the passed devicePixelRatio), and two 1px samples at the passed points
 * (single object argument).
 */
async function readStage(
  page: import('@playwright/test').Page,
): Promise<StageRead | null> {
  const wrapper = page.locator('div.fixture-canvas');
  const client = await wrapper.evaluate((el) => ({
    w: el.clientWidth,
    h: el.clientHeight,
  }));
  if (client.w <= 0 || client.h <= 0) return null;
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  const s = edgeSamples(client.w, client.h);
  const read = await page
    .locator('div.fixture-canvas canvas')
    .evaluate((c, args) => {
      if (!(c instanceof HTMLCanvasElement)) {
        throw new Error('stage element is not an HTMLCanvasElement');
      }
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (ctx === null) throw new Error('stage canvas has no 2d context');
      const pick = (x: number, y: number) => {
        const d = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
        return [d[0], d[1], d[2], d[3]] as [number, number, number, number];
      };
      return {
        stageW: c.width / args.dpr,
        stageH: c.height / args.dpr,
        inside: pick(args.inside.x * args.dpr, args.inside.y * args.dpr),
        outside: pick(args.outside.x * args.dpr, args.outside.y * args.dpr),
      };
    }, { inside: s.inside, outside: s.outside, dpr });
  return { wrapperW: client.w, wrapperH: client.h, ...read };
}

async function verifyLayout(
  page: import('@playwright/test').Page,
  label: string,
): Promise<StageRead> {
  // Predicate only returns a boolean; the sample is read fresh after the poll
  // resolves (the closure must not be relied on to expose it).
  const poll = async (): Promise<boolean> => {
    const s = await readStage(page);
    if (s === null) return false;
    // Stage must be exactly the fixture wrapper's client size.
    if (s.stageW !== s.wrapperW || s.stageH !== s.wrapperH) return false;
    const p = edgeSamples(s.wrapperW, s.wrapperH);
    const expInside = expectedAt(s.wrapperW, s.wrapperH, p.inside.x, p.inside.y);
    const expOutside = expectedAt(s.wrapperW, s.wrapperH, p.outside.x, p.outside.y);
    const ok = (got: readonly number[], exp: { r: number; g: number; b: number; a: number }) =>
      got[0] === exp.r && got[1] === exp.g && got[2] === exp.b && got[3] === exp.a;
    return ok(s.inside, expInside) && ok(s.outside, expOutside);
  };
  await expect.poll(poll, { timeout: 15_000, intervals: [100], message: `${label}: fitted fixture pixels` }).toBe(true);

  const sample = await readStage(page);
  expect(sample, `${label}: stage became unreadable after a passing poll`).not.toBeNull();
  return sample as StageRead;
}

test('fitted fixture renders the synthetic image before and after a viewport resize', async ({ page }) => {
  await page.goto('/?fixture=1');

  // Wide viewport -> side letterbox (initial decode + fit).
  await page.setViewportSize({ width: 1280, height: 500 });
  const first = await verifyLayout(page, 'initial wide');

  // Narrow tall viewport -> top/bottom letterbox (ResizeObserver refit).
  await page.setViewportSize({ width: 500, height: 1200 });
  const second = await verifyLayout(page, 'after resize narrow-tall');

  // The refit must actually move the Stage: width shrinks, height grows.
  expect(second.stageW, 'stage width decreases after resize').toBeLessThan(first.stageW);
  expect(second.stageH, 'stage height increases after resize').toBeGreaterThan(first.stageH);
});
