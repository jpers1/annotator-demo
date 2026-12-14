/**
 * WO-02 slice A1 — fitted fixture canvas (dev + `?fixture=1` only).
 *
 * Renders the synthetic 640×480 local image (see `fixtureImage.ts`) as the
 * single background layer of a Konva stage, fitted to the available workspace
 * area with the domain's `fitToView` and a `ResizeObserver` so the viewport
 * follows the window/container size without mutating any geometry (viewport
 * and decoded image stay separate from the model — AGENTS.md invariant 2).
 *
 * This slice has no tools: no input is enabled, no gestures exist, and the
 * normal scaffold `App` render path is unchanged when the flag is absent.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Layer, Stage } from 'react-konva';
import {
  FIXTURE_IMAGE_HEIGHT,
  FIXTURE_IMAGE_WIDTH,
  createFixtureCanvas,
  createFixtureDocument,
  isFixtureRequested,
} from './fixtureImage';
import { fitToView } from '../domain/transforms';
import type { ViewTransform } from '../domain/transforms';

/**
 * Observe an element's content-box size in CSS pixels and keep a
 * `fitToView` transform plus the measured size in sync. The initial fit runs
 * synchronously before the first paint so the stage has the right size
 * immediately; every later `ResizeObserver` delivery refits. Zero-size frames
 * are ignored so `fitToView` never sees a non-positive viewport.
 */
function useFitViewport(containerRef: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [transform, setTransform] = useState<ViewTransform | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (element === null) return;

    const refit = (width: number, height: number) => {
      if (width <= 0 || height <= 0) return;
      setSize({ width, height });
      setTransform(fitToView(FIXTURE_IMAGE_WIDTH, FIXTURE_IMAGE_HEIGHT, width, height));
    };

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        refit(width, height);
      }
    });
    observer.observe(element);
    refit(element.clientWidth, element.clientHeight);
    return () => observer.disconnect();
  }, [containerRef]);

  return { size, transform };
}

function FixtureCanvasView() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { size, transform } = useFitViewport(containerRef);

  // The decoded image and the empty document are viewport-local adapter state,
  // not model state: created once, never written to the network.
  const fixture = useMemo(() => createFixtureCanvas(), []);
  const document = useMemo(() => createFixtureDocument(), []);

  if (size === null || transform === null) {
    return <div ref={containerRef} className="fixture-canvas" aria-busy="true" />;
  }

  return (
    <div
      ref={containerRef}
      className="fixture-canvas"
      role="img"
      aria-label={`Synthetic 640 by 480 fixture image, fitted. Document ${document.imageId}.`}
    >
      <Stage
        width={size.width}
        height={size.height}
        pixelRatio={window.devicePixelRatio}
      >
        <Layer>
          <Image
            image={fixture}
            scaleX={transform.scale}
            scaleY={transform.scale}
            x={transform.offsetX}
            y={transform.offsetY}
            width={FIXTURE_IMAGE_WIDTH}
            height={FIXTURE_IMAGE_HEIGHT}
          />
        </Layer>
      </Stage>
    </div>
  );
}

export default function FixtureCanvas() {
  if (!isFixtureRequested()) {
    return null;
  }
  return <FixtureCanvasView />;
}
