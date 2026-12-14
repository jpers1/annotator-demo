/**
 * WO-02 slices A1/B1 — fitted fixture canvas (dev + `?fixture=1` only).
 *
 * Renders the synthetic 640×480 local image (see `fixtureImage.ts`) as the
 * background of a Konva stage, fitted to the available workspace area with the
 * domain's `fitToView` and a `ResizeObserver` so the viewport follows the
 * window/container size without mutating any geometry (viewport and decoded
 * image stay separate from the model — AGENTS.md invariant 2).
 *
 * Fit structure: a single Konva `Group` carries the fit transform
 * (x/y = fit offset, scaleX/scaleY = fit scale) and contains the background
 * image plus every shape at native image coordinates. Konva's own x/y are not
 * scaled by a node's own scale (only the parent `offset` attr is), so shapes
 * must be children of the fitted group rather than individually scaled.
 *
 * Slice B1 adds one tool: a Rectangle draw tool. With the tool active, a
 * left-button drag previews a draft rectangle (transient state — never
 * committed until pointer up) and commits exactly one `createShape` through
 * the existing `BoundedHistory` (one history entry per completed gesture —
 * AGENTS.md invariant 4). Stage-local pointer points are mapped to image
 * coordinates with `screenToImage` plus the fit transform, endpoints are
 * clamped to the image and corners normalized, so either drag direction
 * yields the same geometry. Escape cancels the draft; invalid or undersize
 * drags leave the document untouched. Committed rectangles render in
 * document order with a translucent fill and a visible outline, so overlaps
 * stay readable. The fixture itself (fixtureImage.ts) remains passive: this
 * component is the only reader/writer of the document.
 *
 * Dev/test observation: a hidden, read-only JSON `<output>` element inside
 * the fixture shows the committed document (no window globals) so Playwright
 * can assert on the model output. It is DEV-gated with the fixture and never
 * shipped in production builds.
 *
 * Slice B2 adds Undo and Redo buttons bound to the same `BoundedHistory`
 * line: `line.undo()`/`line.redo()` return the restored snapshot, which is
 * mirrored into React state (same pattern as `commit`), and the buttons are
 * disabled exactly while `canUndo`/`canRedo` are false. No keyboard
 * shortcuts are added here. The normal scaffold `App` render path is
 * unchanged when the flag is absent.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Group,
  Image,
  Layer,
  Rect as KonvaRect,
  Stage,
} from 'react-konva';
import type Konva from 'konva';
import {
  FIXTURE_IMAGE_HEIGHT,
  FIXTURE_IMAGE_WIDTH,
  createFixtureCanvas,
  createFixtureDocument,
  isFixtureRequested,
} from './fixtureImage';
import { rectangleGeometryFromDrag } from './rectangleGeometry';
import { createShape } from '../domain/commands';
import { BoundedHistory } from '../domain/history';
import { fitToView } from '../domain/transforms';
import type { Vec2, ViewTransform } from '../domain/transforms';
import type { AnnotationDocument, RectangleGeometry, RectangleNode } from '../domain/types';

/** Committed rectangle style: translucent fill + visible outline. */
const RECT_FILL = 'rgba(59, 130, 246, 0.35)';
const RECT_STROKE = '#1d4ed8';
const RECT_STROKE_WIDTH = 1.5;

/** Transient draft state while a left-button drag is in progress. */
interface DraftState {
  start: Vec2;
  current: Vec2;
}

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

/**
 * One bounded history line around the immutable document. The
 * `BoundedHistory` instance is adapter state (created once per mount);
 * committing a command result that is a fresh document reference adds
 * exactly one entry per completed gesture, and no-op commands return the
 * same reference and are skipped by `BoundedHistory`.
 */
function useFixtureHistory(initial: AnnotationDocument) {
  const [line] = useState(() => new BoundedHistory<AnnotationDocument>(initial));
  const [present, setPresent] = useState<AnnotationDocument>(line.getPresent());
  const commit = (next: AnnotationDocument): boolean => {
    const added = line.commit(next);
    if (added) setPresent(line.getPresent());
    return added;
  };
  const undo = () => {
    const restored = line.undo();
    if (restored !== null) setPresent(restored);
  };
  const redo = () => {
    const restored = line.redo();
    if (restored !== null) setPresent(restored);
  };
  // `canUndo`/`canRedo` are read on every render (a state change always
  // triggers one); clicking a button that can no longer act is a no-op, so
  // the button's `disabled` state only needs to track renders.
  return { present, commit, undo, redo, canUndo: line.canUndo(), canRedo: line.canRedo() };
}

/** Name of the next shape the Rectangle tool appends ("Rectangle", "Rectangle 2", ...). */
function nextRectangleName(document: AnnotationDocument): string {
  let count = 0;
  for (const node of document.nodes) {
    if (node.kind === 'rectangle') count += 1;
  }
  return count === 0 ? 'Rectangle' : `Rectangle ${count + 1}`;
}

/** Read the current pointer position in stage-local CSS pixels. */
function stagePointerPosition(stage: Konva.Stage): Vec2 {
  const pointer = stage.getPointerPosition();
  if (pointer === undefined || pointer === null) return { x: 0, y: 0 };
  return { x: pointer.x, y: pointer.y };
}

/** One rectangle in native image coordinates (child of the fitted group). */
function FixtureRect(props: {
  geometry: RectangleGeometry;
  fill: string;
  stroke: string;
  strokeWidth: number;
  dash?: number[];
}) {
  const { geometry, fill, stroke, strokeWidth, dash } = props;
  return (
    <KonvaRect
      x={geometry.x}
      y={geometry.y}
      width={geometry.width}
      height={geometry.height}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      dash={dash}
    />
  );
}

function FixtureCanvasView() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { size, transform } = useFitViewport(containerRef);

  // The decoded image is viewport-local adapter state: created once, never
  // written to the network. The document lives in the bounded history.
  const fixture = useMemo(() => createFixtureCanvas(), []);
  const history = useFixtureHistory(createFixtureDocument());
  const document = history.present;

  const [tool, setTool] = useState<'select' | 'rectangle'>('select');
  const [draft, setDraft] = useState<DraftState | null>(null);

  // Gesture handlers run outside React's render cycle; keep the latest
  // values reachable without rebinding the Stage on every render.
  const toolRef = useRef(tool);
  const transformRef = useRef(transform);
  const draftRef = useRef(draft);
  const historyRef = useRef(history);
  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);
  useEffect(() => {
    transformRef.current = transform;
  }, [transform]);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  const stageRef = useRef<Konva.Stage | null>(null);

  // Escape cancels an in-progress draft without touching the document.
  const hasDraft = draft !== null;
  useEffect(() => {
    if (!hasDraft) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDraft(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasDraft]);

  const beginDraft = () => {
    const stage = stageRef.current;
    if (stage === null || toolRef.current !== 'rectangle') return;
    const position = stagePointerPosition(stage);
    setDraft({ start: position, current: position });
  };

  const moveDraft = () => {
    const stage = stageRef.current;
    const current = draftRef.current;
    if (stage === null || current === null) return;
    setDraft({ start: current.start, current: stagePointerPosition(stage) });
  };

  const cancelDraft = () => {
    setDraft(null);
  };

  const finishDraft = () => {
    const stage = stageRef.current;
    const current = draftRef.current;
    const view = transformRef.current;
    setDraft(null);
    if (stage === null || current === null || view === null) return;
    const result = rectangleGeometryFromDrag(
      current.start,
      stagePointerPosition(stage),
      view,
      FIXTURE_IMAGE_WIDTH,
      FIXTURE_IMAGE_HEIGHT,
    );
    if (result.kind !== 'ready') return; // undersize: document stays untouched
    const history = historyRef.current;
    if (history === null) return;
    const created = createShape(history.present, {
      kind: 'rectangle',
      geometry: result.geometry,
      name: nextRectangleName(history.present),
    });
    if (created.ok) {
      // One completed gesture = exactly one history entry; the hook's
      // `commit` also mirrors the new present (and thus the undo/redo
      // disabled states) into React state.
      history.commit(created.document);
    }
    // If the command fails (cannot happen for the pure gesture geometry:
    // bounded, normalized, >= 1 px), the document stays untouched.
  };


  const rectangles = document.nodes.filter(
    (node): node is RectangleNode => node.kind === 'rectangle' && node.visible,
  );

  const draftGeometry =
    draft !== null && transform !== null
      ? rectangleGeometryFromDrag(
          draft.start,
          draft.current,
          transform,
          FIXTURE_IMAGE_WIDTH,
          FIXTURE_IMAGE_HEIGHT,
        )
      : null;
  const draftRect =
    draftGeometry !== null && draftGeometry.kind === 'ready' ? draftGeometry.geometry : null;

  return (
    <div className="fixture-canvas-wrap">
      <div className="fixture-toolbar" role="toolbar" aria-label="Fixture tools">
        <button
          type="button"
          data-testid="tool-rectangle"
          className={tool === 'rectangle' ? 'tool active' : 'tool'}
          aria-pressed={tool === 'rectangle'}
          onClick={() => {
            setTool(tool === 'rectangle' ? 'select' : 'rectangle');
            cancelDraft();
          }}
        >
          Rectangle
        </button>
        <button
          type="button"
          data-testid="history-undo"
          className="tool"
          disabled={!history.canUndo}
          onClick={history.undo}
        >
          Undo
        </button>
        <button
          type="button"
          data-testid="history-redo"
          className="tool"
          disabled={!history.canRedo}
          onClick={history.redo}
        >
          Redo
        </button>
      </div>
      <div
        ref={containerRef}
        className="fixture-canvas"
        role="img"
        aria-label={`Synthetic 640 by 480 fixture image, fitted. Document ${document.imageId}.`}
      >
        {size !== null && transform !== null ? (
        <Stage
          ref={stageRef}
          width={size.width}
          height={size.height}
          pixelRatio={window.devicePixelRatio}
          onMouseDown={(e) => {
            if (e.evt.button === 0) beginDraft();
          }}
          onMouseMove={moveDraft}
          onMouseUp={finishDraft}
          onMouseLeave={cancelDraft}
        >
          <Layer>
            {/* The single fitted group: background + shapes at native image
                coordinates, positioned/scaled by the fit transform. */}
            <Group x={transform.offsetX} y={transform.offsetY} scaleX={transform.scale} scaleY={transform.scale}>
              <Image image={fixture} width={FIXTURE_IMAGE_WIDTH} height={FIXTURE_IMAGE_HEIGHT} />
              {/* Committed rectangles in document order (earlier = underneath). */}
              {rectangles.map((rect) => (
                <FixtureRect
                  key={rect.id}
                  geometry={rect.geometry}
                  fill={RECT_FILL}
                  stroke={RECT_STROKE}
                  strokeWidth={RECT_STROKE_WIDTH}
                />
              ))}
              {/* Transient draft preview (never committed). */}
              {draftRect !== null && (
                <FixtureRect
                  geometry={draftRect}
                  fill={RECT_FILL}
                  stroke={RECT_STROKE}
                  strokeWidth={RECT_STROKE_WIDTH}
                  dash={[6, 4]}
                />
              )}
            </Group>
          </Layer>
        </Stage>
        ) : (
          <div className="fixture-canvas-loading" aria-busy="true" />
        )}
      </div>
      <p className="fixture-status" role="status" aria-live="polite">
        Fixture: {rectangles.length} rectangle(s) in the document.
        {hasDraft ? ' Drag in progress (Escape cancels).' : ''}
      </p>
      {/* Dev-fixture-only, read-only model output for e2e assertions. */}
      <output
        data-testid="fixture-model"
        className="fixture-model-output"
        aria-hidden="true"
      >
        {JSON.stringify(document)}
      </output>
    </div>
  );
}

export default function FixtureCanvas() {
  if (!isFixtureRequested()) {
    return null;
  }
  return <FixtureCanvasView />;
}
