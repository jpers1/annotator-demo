/**
 * WO-02 slices A1/B1/B2/C1/C2/D/E/F — fitted fixture canvas (dev + `?fixture=1` only).
 *
 * Renders the synthetic 640×480 local image (see `fixtureImage.ts`) as the
 * background of a Konva stage, fitted to the available workspace area with the
 * domain's `fitToView` and a `ResizeObserver` so the viewport follows the
 * window/container size without mutating any geometry (viewport and decoded
 * image stay separate from the model — AGENTS.md invariant 2).
 *
 * View structure: a single Konva `Group` carries the current view transform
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
 * Slice D adds a Circle tool beside Rectangle, reusing the same
 * left-drag draft path: the drag start maps to the image-space center and
 * the radial distance from it (to the clamped drag endpoint) is the radius,
 * clamped so the whole circle stays within the image and at least 1 image
 * pixel (otherwise the draft is rejected, document untouched). Same rules
 * as Rectangle: transient dashed preview, Escape cancels, one
 * `createShape` + one `BoundedHistory` entry on pointer up. Committed
 * circles render in the shared document order (mixed with rectangles).
 *
 * Slice B2 adds Undo and Redo buttons bound to the same `BoundedHistory`
 * line: `line.undo()`/`line.redo()` return the restored snapshot, which is
 * mirrored into React state (same pattern as `commit`), and the buttons are
 * disabled exactly while `canUndo`/`canRedo` are false. No keyboard
 * shortcuts are added here. The normal scaffold `App` render path is
 * unchanged when the flag is absent.
 *
 * Slice C1 adds bounded, cursor-relative wheel zoom and a Fit button. The
 * wheel listener (native, non-passive, on the canvas wrapper) applies
 * `zoomAtPoint` with the existing domain transform: the image point under
 * the cursor stays under the cursor while the scale changes, and the scale
 * is clamped to `[0.25, 8]` times the current fit scale (bounds are local
 * editor constants; the domain `zoomAtPoint`/`fitToView` are reused as is).
 * The listener calls `event.preventDefault()` so the page never scrolls
 * while the pointer is over the canvas. Fit recomputes `fitToView` from the
 * wrapper's live measured dimensions (the same source as the initial fit and
 * resize refits) and resets the transform to it. The zoom percentage shown in
 * the status line is the current scale as a percentage of the fit scale
 * (100% = fitted view). The view transform is transient viewport state only:
 * it never enters the `BoundedHistory` model line, so zoom and Fit leave the
 * document byte-identical.
 *
 * Slice C2 adds panning, two ways, both moving ONLY the view offset by the
 * stage-local pointer delta (the scale is untouched, so the image point
 * under the cursor stays under the cursor — the view is a pure
 * translation): a persistent Pan toolbar tool (left-button drag pans), and
 * a temporary Pan while Space is held (from any tool — in particular it
 * suppresses a Rectangle drag started while Space is down). Space keyup and
 * window blur both clear the temporary Pan (a missed keyup after focus loss
 * must not stick); the Space keydown handler calls `preventDefault` so
 * holding Space cannot scroll the page mid-gesture. Panning is viewport
 * state only: it never enters the model history and leaves the document
 * byte-identical (invariants 2 and 4). Wheel zoom and Fit keep working
 * while Pan is active.
 *
 * Slice E adds a Polygon tool beside Rectangle and Circle. Vertices are
 * collected from discrete left-button clicks, each stored in IMAGE
 * coordinates at click time through the CURRENT view transform
 * (`screenToImage` + `clampToImage` — AGENTS.md invariant 2: stored
 * coordinates are original image pixels, viewport-independent). The draft
 * keeps image-space vertices only (never screen clicks or a frozen
 * transform), so panning or zooming between vertices cannot distort
 * anything; a new click is simply mapped through whatever view is current.
 * The preview is a transient open `Konva.Line` that never commits. Enter or
 * the toolbar Finish button commits the draft ONCE through the existing
 * `createShape`/`BoundedHistory` (one history entry per completed gesture —
 * invariant 4); the command's `geometryError` (the shared v1 contract)
 * rejects incomplete (< 3 vertices), duplicate-vertex, out-of-bounds or
 * zero-area drafts and leaves the document byte-identical. Escape cancels.
 * No repeated closing point is ever recorded, and a click whose image point
 * duplicates a recorded vertex is ignored. Panning takes priority: the Pan
 * tool or held Space pans (and a Space-held or Pan-tool press never records
 * a polygon vertex — the Polygon tool only records clicks when pan is not
 * armed). Committed polygons render with `Konva.Line` (closed) in the shared
 * document order, mixed with rectangles and circles.
 *
 * Slice F adds a Select mode (active by default, with its own toolbar
 * button): a left-button press on a committed shape selects it and a
 * press on the background clears the selection. The hit is Konva's own
 * `evt.target` — each committed shape carries its native Konva `id`
 * (the document node's stable UUID), and the target's `id()` is the
 * selected id (an empty id means background). Committed shapes keep their
 * translucent fill and outline; a selected shape renders a distinct,
 * un-dashed highlight outline, and the status line names the selected
 * shape. The selection is transient viewport state (like the tool and the
 * view transform): it never enters the model history, so selecting,
 * deselecting, undoing or redoing leave the document byte-identical. A
 * freshly committed shape selects itself; a stale selection (the shape
 * was removed by undo/redo or a later document change) is cleared
 * automatically. Panning still takes priority in every tool, including
 * Select: a Pan-tool or held-Space press never changes the selection.
 * Draft previews (rectangle/circle drag and polygon clicks) are rendered
 * with `listening={false}` so they are never hit-testable and never
 * receive or forward pointer events.
 *
 * Slice G adds moving the selected shape in Select mode. In Select mode a
 * committed shape that is the current selection is draggable with Konva's
 * native `draggable` (disabled whenever the Pan tool or held Space is
 * active, so pan keeps priority). The transient drag is Konva's own node
 * position; nothing commits during the drag. Because the viewport transform
 * sits on the parent fitted group, the shape's own x/y are its local
 * image-space position, so on drag end the image-space translation is the
 * dragged node's local position minus the authoritative model position —
 * exactly the expected translation, independent of the current zoom
 * (invariant 2).
 * The renderer position is then restored explicitly (rect x/y = top-left,
 * circle cx/cy = center, polygon = origin 0,0 with absolute points), a
 * single `moveShape` runs on the present document and, only when the
 * result is valid, is committed once through the existing `BoundedHistory`
 * (one gesture = one history step). A rejected move (e.g. the shape would
 * leave the image) is NOT committed: the document stays byte-identical,
 * the renderer is restored to the model and a short status is shown. No
 * resize (slice H) or new gesture framework is added.
 *
 * Slice H adds RESIZING the single selected RECTANGLE in Select mode with
 * one Konva `Transformer` (no new gesture framework). The Transformer is a
 * sibling of the scaled image `Group` inside the existing `Layer` — it
 * renders its anchors in stage coordinates (its own transform, not the
 * fitted group's scale) and is attached to the selected native rectangle
 * through the Stage/shape id. `rotateEnabled={false}`,
 * `flipEnabled={false}`, `keepRatio={false}` and `ignoreStroke` keep it a
 * plain 8-handle resize (no rotation, no flips/mirrors, edges move
 * independently, anchor hit regions exactly cover the native geometry).
 * While a handle is dragged the native rectangle's local x/y and unit
 * scaleX/scaleY are the transient preview (local image units — the
 * viewport scale is on the parent fitted group, so the math is zoom-
 * independent — invariant 2). On `transformend` the committed geometry is
 * read from the node's local x/y plus its unit-scaled model
 * width/height (independently for x and y), the node's position and scale
 * are restored (unit scale, authoritative position) and a single
 * `updateShapeGeometry` runs: only a valid, bounded result is committed
 * once through the existing `BoundedHistory` (one gesture = one history
 * step); a rejected result is NOT committed — the document stays
 * byte-identical, the renderer is restored to the model and a short status
 * is shown. Moving a selected shape (slice G) is unchanged.
 *
 * Slice I extends the SAME Konva Transformer to the single selected
 * CIRCLE: the one Transformer's configuration is now conditional on the
 * selected kind — a CIRCLE carries `keepRatio={true}` plus
 * `enabledAnchors` restricted to the four CORNERS only, so it is resized
 * by uniform scale around its opposite (fixed) corner and always remains
 * circular (its model is a single radius; no separate axes and no
 * rotation or flips), while the RECTANGLE path is unchanged (all eight
 * anchors, independent edges). The circle's native Konva geometry lives
 * on `x`/`y` (the center) and `radius`; during a corner handle drag
 * Konva rewrites the local x/y and a UNIFORM scaleX/scaleY in place (the
 * viewport scale is on the parent fitted group, as for rectangles — the
 * math is zoom-independent, invariant 2). On `transformend` the committed
 * geometry is normalized to ONE native `{cx, cy, radius}` update:
 * `cx`/`cy` are read from the node's local x/y and `radius` from the
 * model radius times the uniform positive local scale (a non-uniform,
 * non-finite or non-positive scale is invalid and is never committed).
 * The temporary scale and position are reset (unit scale, authoritative
 * center) before the single `updateShapeGeometry` runs, exactly as for
 * rectangles: only a valid, image-bounded result is committed once
 * through the existing `BoundedHistory` (one gesture = one history step);
 * an invalid or out-of-bounds result is NOT committed — the document
 * stays byte-identical, the renderer is already restored and a short
 * status is shown. Polygon resizing stays out of scope (the Transformer
 * never attaches to a polygon).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Circle as KonvaCircle,
  Group,
  Image,
  Layer,
  Line as KonvaLine,
  Rect as KonvaRect,
  Stage,
  Transformer,
} from 'react-konva';
import type Konva from 'konva';
import {
  FIXTURE_IMAGE_HEIGHT,
  FIXTURE_IMAGE_WIDTH,
  createFixtureCanvas,
  createFixtureDocument,
  isFixtureRequested,
} from './fixtureImage';
import { circleGeometryFromDrag } from './circleGeometry';
import { polygonAppendClick, polygonClickToImage } from './polygonGeometry';
import { rectangleGeometryFromDrag } from './rectangleGeometry';
import { createShape, moveShape, updateShapeGeometry } from '../domain/commands';
import { BoundedHistory } from '../domain/history';
import { fitToView, zoomAtPoint } from '../domain/transforms';
import type { Vec2, ViewTransform } from '../domain/transforms';
import type {
  AnnotationDocument,
  CircleGeometry,
  CircleNode,
  PolygonGeometry,
  PolygonNode,
  RectangleGeometry,
  RectangleNode,
} from '../domain/types';

/** Committed rectangle style: translucent fill + visible outline. */
const RECT_FILL = 'rgba(59, 130, 246, 0.35)';
const RECT_STROKE = '#1d4ed8';
const RECT_STROKE_WIDTH = 1.5;
/** Committed circle style: translucent fill + visible outline. */
const CIRCLE_FILL = 'rgba(16, 185, 129, 0.35)';
const CIRCLE_STROKE = '#047857';
const CIRCLE_STROKE_WIDTH = 1.5;
/** Committed polygon style: translucent fill + visible outline. */
const POLYGON_FILL = 'rgba(168, 85, 247, 0.35)';
const POLYGON_STROKE = '#7e22ce';
const POLYGON_STROKE_WIDTH = 1.5;
/** Selection highlight: distinct from every committed shape stroke. */
const SELECT_STROKE = '#f97316';
const SELECT_STROKE_WIDTH = 2.5;

/** Per-notch wheel-zoom factor: deltaY -100 (one notch) multiplies the scale by this. */
const WHEEL_ZOOM_STEP = 1.125;
/**
 * Wheel-zoom bounds as a factor of the current fit scale (1 = fitted view):
 * the scale may not go below 25% nor above 800% of the fit scale. Local to
 * the fixture editor; the domain helpers stay bound-free.
 */
const MIN_ZOOM_FACTOR = 0.25;
const MAX_ZOOM_FACTOR = 8;

/** Active tool: the persistent toolbar selection. The pan tool makes every
 *  left-button drag a pan gesture; select (slice F) hit-tests with Konva's
 *  own pointer target and is the default tool. */
type Tool = 'select' | 'rectangle' | 'circle' | 'polygon' | 'pan';

/** Transient draft state while a left-button drag is in progress. */
interface DraftState {
  start: Vec2;
  current: Vec2;
}

/** In-progress left-button pan gesture: the stage-local pointer position at
 *  pointer-down plus the running stage-local offset delta from it. */
interface PanState {
  start: Vec2;
  delta: Vec2;
}

/** Transient polygon draft: the vertices recorded so far, each in IMAGE
 *  coordinates (mapped through the current view at click time, clamped to
 *  the image). No screen positions or transforms are retained: panning or
 *  zooming between clicks cannot distort recorded vertices (invariant 2). */
interface PolygonDraftState {
  points: PolygonGeometry['points'];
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
  // The scale the current wrapper dimensions would produce under
  // `fitToView`. Wheel zoom bounds are expressed relative to it and the
  // displayed percentage is the current scale over it (100% = fitted view).
  const [fitScale, setFitScale] = useState<number | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (element === null) return;

    const refit = (width: number, height: number) => {
      if (width <= 0 || height <= 0) return;
      setSize({ width, height });
      const next = fitToView(FIXTURE_IMAGE_WIDTH, FIXTURE_IMAGE_HEIGHT, width, height);
      setTransform(next);
      setFitScale(next.scale);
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

  // Viewport-local setter for the wheel zoom / Fit (the transform is
  // transient viewport state and never enters the model history).
  const setView = setTransform;

  return { size, transform, fitScale, setView };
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
  return {
    present,
    commit,
    undo,
    redo,
    canUndo: line.canUndo(),
    canRedo: line.canRedo(),
    // The underlying line, so callers can read the restored document
    // synchronously after undo/redo (the React state update is async).
    line,
  };
}

/**
 * Slice F: the selected committed shape (visible, present in the given
 * document), or undefined when the id is absent (no selection) or the shape
 * was removed from / is not visible in that document. Pure: the render uses
 * it for the highlight + status name, and the Undo/Redo buttons use it to
 * clear a stale transient selection in the same click.
 */
function selectedShapeIn(
  document: AnnotationDocument,
  selectedId: string | null,
): RectangleNode | CircleNode | PolygonNode | undefined {
  if (selectedId === null) return undefined;
  const node = document.nodes.find((n) => n.id === selectedId);
  if (node === undefined || node.kind === 'group' || !node.visible) return undefined;
  return node;
}

/** Name of the next shape the Rectangle tool appends ("Rectangle", "Rectangle 2", ...). */
function nextRectangleName(document: AnnotationDocument): string {
  let count = 0;
  for (const node of document.nodes) {
    if (node.kind === 'rectangle') count += 1;
  }
  return count === 0 ? 'Rectangle' : `Rectangle ${count + 1}`;
}

/** Name of the next shape the Circle tool appends ("Circle", "Circle 2", ...). */
function nextCircleName(document: AnnotationDocument): string {
  let count = 0;
  for (const node of document.nodes) {
    if (node.kind === 'circle') count += 1;
  }
  return count === 0 ? 'Circle' : `Circle ${count + 1}`;
}

/** Name of the next shape the Polygon tool appends ("Polygon", "Polygon 2", ...). */
function nextPolygonName(document: AnnotationDocument): string {
  let count = 0;
  for (const node of document.nodes) {
    if (node.kind === 'polygon') count += 1;
  }
  return count === 0 ? 'Polygon' : `Polygon ${count + 1}`;
}

/**
 * Stage-local (CSS px) pointer position computed directly from a native
 * MouseEvent's clientX/clientY. Unlike `stage.getPointerPosition()` (which
 * lags the actual pointer by one Konva animation frame), the native event
 * carries the exact pointer position at the moment of the event, so a pan
 * gesture's offset delta tracks the real pointer without compounding
 * errors. `stageEl` is the stage's backing `<canvas>` element (its
 * boundingRect gives the stage-local origin in the viewport).
 */
function eventPointerPosition(evt: MouseEvent, stageEl: HTMLCanvasElement): Vec2 {
  const rect = stageEl.getBoundingClientRect();
  return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
}

/** One rectangle in native image coordinates (child of the fitted group). */
function FixtureRect(props: {
  geometry: RectangleGeometry;
  /** Native Konva node id (the document node's stable UUID) for hit identity. */
  id?: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  /** Selection highlight: a distinct, un-dashed outline. */
  selected?: boolean;
  /** Draft previews never participate in hit testing (slice F). */
  listening?: boolean;
  dash?: number[];
  /** Slice G: when the shape is the selected one (Select mode, pan not
   *  armed), Konva's native drag provides the transient move preview. */
  draggable?: boolean;
  /** Slice G: committed exactly once on the drag's pointer-up. */
  onDragEnd?: (evt: Konva.KonvaEventObject<DragEvent>) => void;
}) {
  const { geometry, id, fill, stroke, strokeWidth, selected, listening, dash, draggable, onDragEnd } =
    props;
  return (
    <>
      <KonvaRect
        id={id}
        x={geometry.x}
        y={geometry.y}
        width={geometry.width}
        height={geometry.height}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        dash={dash}
        listening={listening}
        draggable={draggable}
        onDragEnd={onDragEnd}
      />
      {selected ? (
        <KonvaRect
          listening={false}
          x={geometry.x}
          y={geometry.y}
          width={geometry.width}
          height={geometry.height}
          stroke={SELECT_STROKE}
          strokeWidth={SELECT_STROKE_WIDTH}
        />
      ) : null}
    </>
  );
}

/** One circle in native image coordinates (child of the fitted group). */
function FixtureCircle(props: {
  geometry: CircleGeometry;
  id?: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  selected?: boolean;
  listening?: boolean;
  dash?: number[];
  /** Slice G: when the shape is the selected one (Select mode, pan not
   *  armed), Konva's native drag provides the transient move preview. */
  draggable?: boolean;
  /** Slice G: committed exactly once on the drag's pointer-up. */
  onDragEnd?: (evt: Konva.KonvaEventObject<DragEvent>) => void;
}) {
  const { geometry, id, fill, stroke, strokeWidth, selected, listening, dash, draggable, onDragEnd } =
    props;
  return (
    <>
      <KonvaCircle
        id={id}
        x={geometry.cx}
        y={geometry.cy}
        radius={geometry.radius}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        dash={dash}
        listening={listening}
        draggable={draggable}
        onDragEnd={onDragEnd}
      />
      {selected ? (
        <KonvaCircle
          listening={false}
          x={geometry.cx}
          y={geometry.cy}
          radius={geometry.radius}
          stroke={SELECT_STROKE}
          strokeWidth={SELECT_STROKE_WIDTH}
        />
      ) : null}
    </>
  );
}

/** One polygon in native image coordinates (child of the fitted group).
 *  Rendered with `Konva.Line` (closed): the stored vertices are the outline
 *  and the nonzero fill rule fills the interior (DATA_MODEL.md: no holes,
 *  single contour). */
function FixturePolygon(props: {
  geometry: PolygonGeometry;
  id?: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  selected?: boolean;
  listening?: boolean;
  dash?: number[];
  /** Slice G: when the shape is the selected one (Select mode, pan not
   *  armed), Konva's native drag provides the transient move preview. */
  draggable?: boolean;
  /** Slice G: committed exactly once on the drag's pointer-up. */
  onDragEnd?: (evt: Konva.KonvaEventObject<DragEvent>) => void;
}) {
  const { geometry, id, fill, stroke, strokeWidth, selected, listening, dash, draggable, onDragEnd } =
    props;
  const points = geometry.points.flatMap((pt) => [pt.x, pt.y]);
  return (
    <>
      <KonvaLine
        id={id}
        points={points}
        closed
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        dash={dash}
        listening={listening}
        draggable={draggable}
        onDragEnd={onDragEnd}
      />
      {selected ? (
        <KonvaLine
          listening={false}
          points={points}
          closed
          stroke={SELECT_STROKE}
          strokeWidth={SELECT_STROKE_WIDTH}
        />
      ) : null}
    </>
  );
}

function FixtureCanvasView() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { size, transform, fitScale, setView } = useFitViewport(containerRef);

  // The decoded image is viewport-local adapter state: created once, never
  // written to the network. The document lives in the bounded history.
  const fixture = useMemo(() => createFixtureCanvas(), []);
  const history = useFixtureHistory(createFixtureDocument());
  const document = history.present;

  const [tool, setTool] = useState<Tool>('select');
  const [draft, setDraft] = useState<DraftState | null>(null);
  // Temporary Pan while Space is held (cleared on keyup and on window blur).
  const [spacePan, setSpacePan] = useState(false);
  // The running pan gesture (active while the Pan tool or held Space pans).
  const [pan, setPan] = useState<PanState | null>(null);
  // In-progress polygon draft (slice E): clicks + the view transform frozen
  // at the first click. Transient — never committed until Enter/Finish.
  const [polygonDraft, setPolygonDraft] = useState<PolygonDraftState | null>(null);
  // The selected committed shape's node id (slice F). Transient viewport
  // state: it never enters the model history, and no selection change ever
  // adds a history entry. The displayed selected node is derived from the
  // current document on render (an id absent from it renders nothing); the
  // Undo/Redo buttons additionally clear the id when the shape is gone from
  // the restored document.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Slice G: transient short status shown when a move gesture is rejected
  // (the shape would leave the image). Auto-clears after a short delay so
  // the status line does not stick; it never enters the model history.
  const [moveError, setMoveError] = useState<string | null>(null);
  // Slice H: transient short status shown when a rectangle RESIZE gesture is
  // rejected (the resized rectangle would leave the image). Auto-clears like
  // the move status; it never enters the model history.
  const [resizeError, setResizeError] = useState<string | null>(null);

  // Gesture handlers run outside React's render cycle; keep the latest
  // values reachable without rebinding the Stage on every render.
  const toolRef = useRef(tool);
  const transformRef = useRef(transform);
  const draftRef = useRef(draft);
  const historyRef = useRef(history);
  const fitScaleRef = useRef(fitScale);
  const spacePanRef = useRef(spacePan);
  const panRef = useRef(pan);
  const polygonDraftRef = useRef(polygonDraft);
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
  useEffect(() => {
    fitScaleRef.current = fitScale;
  }, [fitScale]);
  useEffect(() => {
    spacePanRef.current = spacePan;
  }, [spacePan]);
  useEffect(() => {
    panRef.current = pan;
  }, [pan]);
  useEffect(() => {
    polygonDraftRef.current = polygonDraft;
  }, [polygonDraft]);

  const stageRef = useRef<Konva.Stage | null>(null);
  // Ref to the stage's backing <canvas> element, used to compute
  // stage-local pointer positions from native mouse events (exact, no
  // Konva animation-frame lag).
  const stageElRef = useRef<HTMLCanvasElement | null>(null);
  // Slice H/I: the one Konva Transformer for the single selected RECTANGLE
  // or CIRCLE (rendered as a sibling of the fitted Group). It is
  // attached/detached imperatively through the Stage/shape id — the React
  // node instance only carries its configuration (which differs for
  // circles: `keepRatio` + corner-only anchors, slice I).
  const transformerRef = useRef<Konva.Transformer | null>(null);

  // Keep stageElRef in sync with the mounted stage's canvas element.
  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null) return;
    const container = stage.container();
    stageElRef.current = container instanceof HTMLCanvasElement
      ? container
      : container.querySelector('canvas');
  });

  // Held Space = temporary Pan (slice C2). keydown `Space` arms it (OS
  // auto-repeat is ignored), keyup and window blur disarm it — a missed
  // keyup after the window loses focus must not stick. `preventDefault`
  // stops the page from scrolling while Space is held over the fixture.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.repeat) return;
      event.preventDefault();
      setSpacePan(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== ' ') return;
      setSpacePan(false);
    };
    const onBlur = () => setSpacePan(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Fit restores the fitted view: `fitToView` over the wrapper's live
  // measured dimensions (the same source as the initial fit and the
  // ResizeObserver refits). Viewport state only — the document is untouched.
  // Suppressed while a rectangle draft is in progress so the gesture's
  // endpoints stay in one view transform.
  const fitView = () => {
    if (draftRef.current !== null || polygonDraftRef.current !== null) return;
    const element = containerRef.current;
    if (element === null) return;
    const { clientWidth, clientHeight } = element;
    if (clientWidth <= 0 || clientHeight <= 0) return;
    setView(fitToView(FIXTURE_IMAGE_WIDTH, FIXTURE_IMAGE_HEIGHT, clientWidth, clientHeight));
  };

  // Cursor-relative wheel zoom (slice C1). Native non-passive listener on
  // the canvas wrapper: React's onWheel is passive in some setups, and we
  // must preventDefault to stop the page from scrolling over the canvas.
  // The pointer position is stage-local CSS pixels (the same coordinate
  // space as the transform); the image point under it stays under it while
  // the scale changes (`zoomAtPoint`). The scale is clamped to
  // [MIN_ZOOM_FACTOR, MAX_ZOOM_FACTOR] times the current fit scale. A
  // no-op wheel (clamped back, or no usable transform yet) leaves the
  // transform reference untouched so React does not re-render.
  //
  // Pointer math: the stage fills the wrapper's content box, so a
  // stage-local point is the event's border-box position minus the
  // wrapper's clientLeft/clientTop (border + padding offsets — not the
  // boundingClientRect, which the page can shift).
  //
  // The setter is functional so rapid wheel events compose from the latest
  // committed transform instead of stacking on a stale closure value.
  //
  // While a rectangle draft is in progress the view is frozen: both draft
  // endpoints are recorded in the same view transform, so the committed
  // geometry must be mapped with it (AGENTS.md invariant 2: stored
  // coordinates are image pixels, viewport-independent). Wheel and Fit
  // both no-op until the gesture ends.
  useEffect(() => {
    const element = containerRef.current;
    if (element === null) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      // Frozen during ANY draft: drag endpoints (drag tools) and the
      // polygon's frozen first-click transform must not change mid-gesture.
      if (draftRef.current !== null || polygonDraftRef.current !== null) return;
      const borderBox = element.getBoundingClientRect();
      const pointer: Vec2 = {
        x: event.clientX - borderBox.left - element.clientLeft,
        y: event.clientY - borderBox.top - element.clientTop,
      };
      setView((view: ViewTransform | null) => {
        const fit = fitScaleRef.current;
        if (view === null || fit === null) return view;
        const raw = view.scale * Math.pow(WHEEL_ZOOM_STEP, -event.deltaY / 100);
        const newScale = Math.min(Math.max(raw, MIN_ZOOM_FACTOR * fit), MAX_ZOOM_FACTOR * fit);
        if (newScale === view.scale) return view;
        return zoomAtPoint(view, newScale, pointer);
      });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [containerRef, setView]);

  // Escape cancels an in-progress draft (drag or polygon) without touching
  // the document (a running shape move is cancelled by Konva on Escape,
  // restoring the dragged node's position — nothing to reset here).
  const hasDraft = draft !== null || polygonDraft !== null;
  useEffect(() => {
    if (!hasDraft) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDraft(null);
        setPolygonDraft(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasDraft]);

  // Slice G: auto-clear the transient move-rejected status so it does not
  // stick in the status line.
  useEffect(() => {
    if (moveError === null) return;
    const timer = window.setTimeout(() => setMoveError(null), 3000);
    return () => window.clearTimeout(timer);
  }, [moveError]);
  // Slice H: same auto-clear for a rejected-resize status.
  useEffect(() => {
    if (resizeError === null) return;
    const timer = window.setTimeout(() => setResizeError(null), 3000);
    return () => window.clearTimeout(timer);
  }, [resizeError]);

  // Left-button pointer down. Pan takes PRIORITY over drawing: the Pan
  // tool or held Space starts a pan gesture and NEVER records a polygon
  // vertex (a Space-held or Pan-tool press while the Polygon tool is active
  // pans instead of drawing — panning while armed cannot move the view
  // underneath an in-progress polygon draft, and each recorded vertex stays
  // in the image coordinates it was clicked at). Otherwise a
  // Rectangle/Circle drag draft starts, or (Polygon tool) one vertex is
  // recorded through the CURRENT view transform (slice E).
  const beginGesture = (evt: Konva.KonvaEventObject<MouseEvent>) => {
    const stageEl = stageElRef.current;
    if (stageEl === null) return;
    const toolNow = toolRef.current;
    const position = eventPointerPosition(evt.evt, stageEl);
    // Pan takes priority in EVERY tool, including Select: a Pan-tool press
    // or a held-Space press pans (and suppresses selection while panning —
    // the selection is not changed by a pan gesture in any tool).
    if (toolNow === 'pan' || spacePanRef.current) {
      setPan({ start: position, delta: { x: 0, y: 0 } });
      return;
    }
    if (toolNow === 'select') {
      // Select (slice F): Konva's own hit result (`evt.target`, the
      // topmost LISTENING node under the pointer) carries the selected
      // shape's native Konva id (the document node's stable UUID); the
      // Stage itself (background) carries an empty id and clears the
      // selection. Draft overlays are listening={false} so they are never
      // the target.
      setSelectedId(evt.target.id() || null);
      return;
    }
    if (toolNow === 'polygon') {
      const view = transformRef.current;
      if (view === null) return;
      // Out-of-image clicks are ignored (never clamped): the v1 contract
      // bounds every vertex to the image, so such a click can never
      // contribute a valid vertex.
      const image = polygonClickToImage(position, view, FIXTURE_IMAGE_WIDTH, FIXTURE_IMAGE_HEIGHT);
      if (image === null) return;
      const current = polygonDraftRef.current;
      const appended = polygonAppendClick(
        current !== null ? current.points : [],
        image,
      );
      if (appended !== null) {
        // A click whose image point duplicates a recorded vertex is
        // ignored (no repeated closing point); otherwise the draft — or a
        // fresh one — carries the new vertex.
        setPolygonDraft({ points: appended });
      }
      return;
    }
    if (toolNow !== 'rectangle' && toolNow !== 'circle') return;
    setDraft({ start: position, current: position });
  };

  // Left-button pointer move: pan offset deltas or drag-draft preview.
  // Polygon drafts are click-based: moves between clicks render no preview
  // change (the open `Konva.Line` stays at the recorded vertices).
  const moveDraft = (evt: Konva.KonvaEventObject<MouseEvent>) => {
    const stageEl = stageElRef.current;
    if (stageEl === null) return;
    const runningPan = panRef.current;
    if (runningPan !== null) {
      const position = eventPointerPosition(evt.evt, stageEl);
      setPan({
        start: runningPan.start,
        delta: { x: position.x - runningPan.start.x, y: position.y - runningPan.start.y },
      });
      return;
    }
    const current = draftRef.current;
    if (current === null) return;
    setDraft({ start: current.start, current: eventPointerPosition(evt.evt, stageEl) });
  };

  const cancelDraft = () => {
    if (panRef.current !== null) {
      setPan(null);
      return;
    }
    setDraft(null);
    setPolygonDraft(null);
  };

  /**
   * Pointer left the Stage: only the ACTIVE press is cancelled (the running
   * pan or drag-draft gesture). An in-progress POLYGON draft keeps its
   * recorded image-space vertices, so the user can move the pointer onto
   * the toolbar and press Finish without losing the shape (Escape and tool
   * switching still cancel it — `cancelDraft`).
   */
  const leaveStage = () => {
    if (panRef.current !== null) {
      setPan(null);
      return;
    }
    setDraft(null);
  };

  /**
   * Commit the in-progress polygon draft (Enter or the Finish button,
   * slice E). The recorded image-space vertices (each captured through the
   * view current at its click, so the preview and the commit are
   * identical) are committed ONCE through the existing `createShape`
   * command: the command's `geometryError` check (the shared v1 contract)
   * rejects incomplete (< 3 vertices), duplicate-vertex, out-of-bounds or
   * zero-area drafts and leaves the document byte-identical — a successful
   * commit adds exactly one `BoundedHistory` entry (one gesture = one
   * history step).
   */
  const commitPolygonDraft = useCallback(() => {
    const current = polygonDraftRef.current;
    if (current === null) return;
    setPolygonDraft(null);
    const history = historyRef.current;
    const created = createShape(history.present, {
      kind: 'polygon',
      geometry: { points: current.points },
      name: nextPolygonName(history.present),
    });
    if (created.ok) {
      // One completed gesture = exactly one history entry; the hook's
      // `commit` also mirrors the new present into React state.
      // Slice F: a newly committed shape selects itself (the appended
      // node is the one the gesture just created).
      setSelectedId(created.document.nodes.at(-1)?.id ?? null);
      history.commit(created.document);
    }
    // On failure (incomplete / duplicate / out-of-bounds / zero-area) the
    // command returned an error and the document stays untouched.
  }, []);

  /** Enter finishes the polygon draft (only while the Polygon tool owns the
   *  gesture — the Polygon tool is the only tool that records polygon
   *  clicks, and tool switching cancels any running polygon draft).
   *  `preventDefault` stops the Enter default (button re-fire / form
   *  submission) and the ref guard makes one Enter press commit exactly
   *  once: the handler reads the live refs, so it can stay stable for the
   *  component lifetime (the commit itself is idempotent — a second call
   *  with no draft is a no-op). */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || toolRef.current !== 'polygon') return;
      if (polygonDraftRef.current === null) return;
      event.preventDefault();
      commitPolygonDraft();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commitPolygonDraft]);

  const finishDraft = (evt?: Konva.KonvaEventObject<MouseEvent>) => {
    const stageEl = stageElRef.current;
    if (panRef.current !== null) {
      // Pan gesture complete: the view already carries the final offset, so
      // just drop the running gesture state. The document is untouched and
      // no polygon vertex was or will be recorded (Pan priority).
      setPan(null);
      return;
    }
    const current = draftRef.current;
    const view = transformRef.current;
    setDraft(null);
    if (stageEl === null || current === null || view === null || evt === undefined) return;
    const endPosition = eventPointerPosition(evt.evt, stageEl);
    // The draft was started by exactly one drawing tool (tool switching
    // cancels any running draft), so the active tool is the draft's tool.
    const isCircle = toolRef.current === 'circle';
    const result = isCircle
      ? circleGeometryFromDrag(
          current.start,
          endPosition,
          view,
          FIXTURE_IMAGE_WIDTH,
          FIXTURE_IMAGE_HEIGHT,
        )
      : rectangleGeometryFromDrag(
          current.start,
          endPosition,
          view,
          FIXTURE_IMAGE_WIDTH,
          FIXTURE_IMAGE_HEIGHT,
        );
    if (result.kind !== 'ready') return; // undersize: document stays untouched
    const history = historyRef.current;
    if (history === null) return;
    const created = createShape(
      history.present,
      isCircle
        ? {
            kind: 'circle',
            geometry: result.geometry,
            name: nextCircleName(history.present),
          }
        : {
            kind: 'rectangle',
            geometry: result.geometry,
            name: nextRectangleName(history.present),
          },
    );
    if (created.ok) {
      // One completed gesture = exactly one history entry; the hook's
      // `commit` also mirrors the new present (and thus the undo/redo
      // disabled states) into React state. Slice F: a newly committed
      // shape selects itself (the appended node is the one the gesture
      // just created).
      setSelectedId(created.document.nodes.at(-1)?.id ?? null);
      history.commit(created.document);
    }
    // If the command fails (cannot happen for the pure gesture geometry:
    // bounded, normalized, >= 1 px), the document stays untouched.
  };

  /**
   * Slice G — move the selected shape. Konva's native `draggable` (on the
   * selected committed node only) provides the transient preview while the
   * pointer moves; nothing commits during the drag.
   *
   * The viewport transform (scale + offset) lives on the parent fitted
   * `Group`, not on the shape, so the shape's own x/y are its LOCAL
   * image-space position (rect top-left, circle center, polygon origin 0,0).
   * On `dragend` the image-space translation is the dragged node's local x/y
   * minus the authoritative model position — a plain image-space translation,
   * correct at any zoom (AGENTS.md invariant 2); no grab-point tracking or
   * `screenToImage` is needed.
   *
   * The renderer position is then restored EXPLICITLY to the authoritative
   * local model position for the kind (rect `{x,y}`, circle `{x:cx,y:cy}`,
   * polygon `{x:0,y:0}`) before committing, so the model — not the transient
   * Konva node — is the source of truth (invariant 1). A single `moveShape`
   * runs on the present document and, only when the result is valid, is
   * committed once through `BoundedHistory` (one gesture = one history step).
   * A rejected move (the shape would leave the image) is NOT committed: the
   * document stays byte-identical, the renderer is restored to the model and
   * a short status is shown.
   */
  const onShapeDragEnd = (nodeId: string) => (evt: Konva.KonvaEventObject<DragEvent>) => {
    const history = historyRef.current;
    const node = evt.target as Konva.Node;
    if (history === null) return;
    // The viewport transform (scale + offset) lives on the parent fitted
    // `Group`, not on the shape, so the shape's own x/y are its LOCAL
    // image-space position — Konva's drag has moved it to the (dragged)
    // local position, and the delta from the authoritative model position
    // is exactly the image-space translation, correct at any zoom.
    const shape = history.present.nodes.find(
      (n): n is RectangleNode | CircleNode | PolygonNode => n.id === nodeId && n.kind !== 'group',
    );
    const geometry = shape?.geometry;
    const authoritative: Vec2 | undefined =
      geometry === undefined
        ? undefined
        : 'points' in geometry
          ? { x: 0, y: 0 }
          : 'cx' in geometry
            ? { x: geometry.cx, y: geometry.cy }
            : { x: geometry.x, y: geometry.y };
    if (authoritative === undefined) return;
    const dx = node.x() - authoritative.x;
    const dy = node.y() - authoritative.y;
    // Restore the renderer to the authoritative model position (a plain
    // Konva `position`) before committing, so the model — not the transient
    // dragged node — is the source of truth (invariant 1). The committed
    // document (a new geometry) re-renders the shape at its position either
    // way.
    node.position(authoritative);
    node.getLayer()?.batchDraw();
    if (dx === 0 && dy === 0) return; // no-op: nothing to commit
    const result = moveShape(history.present, nodeId, dx, dy);
    if (result.ok) {
      // One completed gesture = exactly one history entry; the new present
      // (a new geometry object) re-renders the shape at its authoritative
      // position.
      history.commit(result.document);
    } else {
      // Rejected: the document stays byte-identical (never committed) and a
      // short status names the failure (auto-cleared above).
      setMoveError('Move rejected: shape would leave the image.');
    }
  };

  /**
   * Slice H — resize the selected rectangle. The Konva `Transformer`
   * (rendered as a sibling of the fitted `Group` — its anchors are drawn in
   * STAGE coordinates, never scaled by the fitted group) is attached to the
   * single selected rectangle in Select mode. While a handle is dragged,
   * Konva rewrites the native rectangle's LOCAL x/y and scaleX/scaleY in
   * place (the viewport transform sits on the parent fitted group, so the
   * shape's own scale is the transient resize only — no rotation or flip is
   * enabled, and the rectangle's local position tracks the moving corner).
   *
   * On `transformend` the new geometry is read in LOCAL image units and is
   * independent of the current zoom (AGENTS.md invariant 2):
   *   x, y = node.x() / node.y() (the moved top-left corner),
   *   width  = model width  * node.scaleX()  (the x edge was stretched by
   *            scaleX — Konva keeps the original width attribute and
   *            rescales it),
   *   height = model height * node.scaleY().
   *
   * The temporary Konva scale and position are reset BEFORE committing or
   * reverting (restore the node's position to the authoritative model
   * position and its scale to unit): the model — not the transient node —
   * is the source of truth (invariant 1). A single `updateShapeGeometry`
   * runs on the present document and, only when the result is valid (finite,
   * >= 1 image pixel, fully inside the image), is committed once through the
   * existing `BoundedHistory` (one gesture = one history step, invariant 4).
   * A rejected result is NOT committed: the document stays byte-identical,
   * the renderer is already restored above and a short status is shown
   * (auto-cleared). The transformer's own `update()` re-lays its anchors on
   * the restored geometry. A handle drag that produces no change (unit
   * scale, same position) is a no-op: nothing commits and no history entry.
   */
  const onShapeTransformEnd = (evt: Konva.KonvaEventObject<DragEvent>) => {
    const history = historyRef.current;
    if (history === null) return;
    const node = evt.target as Konva.Node;
    const nodeId = node.id();
    // The gesture resizes exactly one shape: the node the Transformer is
    // attached to. If it is no longer a visible rectangle or circle in the
    // present document (document changed mid-gesture), there is nothing to
    // commit.
    const shape = history.present.nodes.find(
      (n): n is RectangleNode | CircleNode =>
        n.id === nodeId && (n.kind === 'rectangle' || n.kind === 'circle') && n.visible,
    );
    // Restore the node to its authoritative state FIRST: the model position
    // (rect top-left, circle center) plus unit scale (the transient Konva
    // scale is a resize artifact, never model data — invariant 1). Whether
    // the commit is accepted or rejected, the renderer must end at the
    // model geometry.
    const geometry = shape?.geometry;
    if (geometry === undefined) {
      node.scale({ x: 1, y: 1 });
      node.getLayer()?.batchDraw();
      return;
    }
    const authoritative: Vec2 =
      'cx' in geometry ? { x: geometry.cx, y: geometry.cy } : { x: geometry.x, y: geometry.y };
    const scaleX = node.scaleX();
    const scaleY = node.scaleY();
    const x = node.x();
    const y = node.y();
    node.scale({ x: 1, y: 1 });
    node.position(authoritative);
    node.getLayer()?.batchDraw();

    let next: RectangleGeometry | CircleGeometry;
    if ('cx' in geometry) {
      // Slice I — circle: the committed geometry is ONE native
      // {cx, cy, radius} update. cx/cy are read from the node's local x/y
      // (its own x/y are its center in image units — the viewport scale is
      // on the parent fitted group), and the radius from the model radius
      // times a UNIFORM positive local scale (the circle Transformer keeps
      // the scale uniform through keepRatio; a non-uniform scale would
      // imply an ellipse, which the model cannot represent, so it is
      // treated as invalid and never committed).
      const uniform =
        Number.isFinite(scaleX) &&
        Number.isFinite(scaleY) &&
        scaleX > 0 &&
        Math.abs(scaleX - scaleY) <= 1e-9;
      const radius = uniform ? geometry.radius * scaleX : NaN;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius)) {
        setResizeError('Resize rejected: invalid geometry.');
        return;
      }
      next = { cx: x, cy: y, radius };
    } else {
      // Slice H — rectangle: the moved top-left corner plus the unit-
      // scaled model width/height (independently for x and y).
      const width = geometry.width * scaleX;
      const height = geometry.height * scaleY;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) {
        setResizeError('Resize rejected: invalid geometry.');
        return;
      }
      next = { x, y, width, height };
    }
    const result = updateShapeGeometry(history.present, nodeId, next);
    if (result.ok) {
      // `updateShapeGeometry` returns the same document reference for a
      // byte-identical geometry (no-op) and `BoundedHistory` skips it, so a
      // handle drag that produced no change adds no history entry.
      history.commit(result.document);
    } else {
      // Rejected (e.g. the resized shape would leave the image or is
      // below the 1 image pixel floor): the document stays byte-identical
      // (never committed) and a short status names the failure.
      setResizeError(
        'cx' in next
          ? 'Resize rejected: circle would leave the image.'
          : 'Resize rejected: rectangle would leave the image.',
      );
    }
  };

  // Apply the running pan: translate ONLY the view offset by the stage-local
  // pointer delta (the scale is untouched — the view is a pure translation,
  // so the image point under the cursor stays under the cursor). The
  // functional setter composes each pointer move from the latest committed
  // transform; the view stays out of the model history (invariant 4).
  // The previously applied cumulative delta (so each pointer move applies
  // only the *incremental* offset change, not the full cumulative delta
  // from the gesture start).
  const appliedPanDeltaRef = useRef<Vec2 | null>(null);
  useEffect(() => {
    if (pan === null) {
      appliedPanDeltaRef.current = null;
      return;
    }
    const prev = appliedPanDeltaRef.current ?? { x: 0, y: 0 };
    const incX = pan.delta.x - prev.x;
    const incY = pan.delta.y - prev.y;
    appliedPanDeltaRef.current = { x: pan.delta.x, y: pan.delta.y };
    if (incX === 0 && incY === 0) return;
    setView((view: ViewTransform | null) =>
      view === null
        ? view
        : {
            ...view,
            offsetX: view.offsetX + incX,
            offsetY: view.offsetY + incY,
          },
    );
  }, [pan, setView]);

  const rectangles = document.nodes.filter(
    (node): node is RectangleNode => node.kind === 'rectangle' && node.visible,
  );
  const circles = document.nodes.filter(
    (node): node is CircleNode => node.kind === 'circle' && node.visible,
  );
  const polygons = document.nodes.filter(
    (node): node is PolygonNode => node.kind === 'polygon' && node.visible,
  );

  // Slice F: the currently selected shape (visible, present in the current
  // document), or undefined when the selection is stale (its shape was
  // removed by undo/redo or any later document change).
  const selectedNode =
    selectedId !== null
      ? (selectedShapeIn(document, selectedId) ?? undefined)
      : undefined;

  // Slice G: the currently selected shape is draggable with Konva's native
  // drag only in Select mode and only when pan is not armed (the Pan tool or
  // held Space keep priority and must never start a shape drag). The
  // selection is transient viewport state, so this is recomputed each render.
  const canDragShape =
    tool === 'select' && !spacePan && selectedId !== null && selectedNode !== undefined;

  // Slice H: the Transformer resizes the single selected RECTANGLE only
  // (circle/polygon resizing is out of scope for this slice) and only in
  // Select mode with pan not armed (the Pan tool or held Space keep
  // priority — a Pan press must never start a resize). It is attached to
  // the native Konva node through the Stage/shape id (the document node's
  // stable UUID) inside an effect that runs after Konva has created the
  // node; it detaches (and the transient selection clears) whenever the
  // selection or the tool changes.
  // Slice I: the resizable selection is a single selected RECTANGLE or
  // CIRCLE (polygons are never attached); the Transformer configuration
  // differs per kind (circles: keepRatio + corner-only anchors).
  const selectedResizableView =
    selectedNode !== undefined &&
    (selectedNode.kind === 'rectangle' || selectedNode.kind === 'circle')
      ? selectedNode
      : undefined;
  const canResizeShape =
    tool === 'select' && !spacePan && selectedResizableView !== undefined;
  const resizeIsCircle =
    selectedResizableView !== undefined && selectedResizableView.kind === 'circle';

  // Slice H/I: keep the ONE Transformer attached to exactly the single
  // selected resizable shape (rectangle or circle — native node looked up
  // through the Stage by its stable UUID). The transformer renders only
  // while `canResizeShape` (Select mode, pan not armed, a visible
  // rectangle or circle is selected); this effect re-runs on every
  // selection/tool change and on each document render, so a stale attach
  // (the shape was removed by undo/redo) or a tool/Space change detaches
  // it. While attached, Konva's Transformer rewrites the native node's
  // local position/scale as the transient resize preview; the node is
  // restored and one bounded `updateShapeGeometry` is committed (or a
  // short status shown) by `onShapeTransformEnd` on `transformend`.
  useEffect(() => {
    const transformer = transformerRef.current;
    if (transformer === null) return;
    if (!canResizeShape || selectedResizableView === undefined) {
      if (transformer.nodes().length > 0) transformer.detach();
      return;
    }
    const stage = stageRef.current;
    if (stage === null) return;
    const node = stage.findOne(`#${selectedResizableView.id}`);
    if (node === null || node === undefined) return; // not created yet
    // (first render); the next effect run (any state change) retries with
    // the live node.
    if (transformer.nodes()[0] !== node) transformer.nodes([node]);
  }, [canResizeShape, selectedResizableView]);

  // The draft preview and the commit use the same pure mapping, selected by
  // the active drawing tool (tool switching cancels any running draft).
  const draftResult =
    draft !== null && transform !== null
      ? tool === 'circle'
        ? circleGeometryFromDrag(
            draft.start,
            draft.current,
            transform,
            FIXTURE_IMAGE_WIDTH,
            FIXTURE_IMAGE_HEIGHT,
          )
        : rectangleGeometryFromDrag(
            draft.start,
            draft.current,
            transform,
            FIXTURE_IMAGE_WIDTH,
            FIXTURE_IMAGE_HEIGHT,
          )
      : null;
  const draftGeometry = draftResult !== null && draftResult.kind === 'ready' ? draftResult.geometry : null;

  return (
    <div className="fixture-canvas-wrap">
      <div className="fixture-toolbar" role="toolbar" aria-label="Fixture tools">
        <button
          type="button"
          data-testid="tool-select"
          className={tool === 'select' ? 'tool active' : 'tool'}
          aria-pressed={tool === 'select'}
          onClick={() => {
            // Switching the persistent tool drops any running gesture.
            cancelDraft();
            setTool('select');
          }}
        >
          Select
        </button>
        <button
          type="button"
          data-testid="tool-rectangle"
          className={tool === 'rectangle' ? 'tool active' : 'tool'}
          aria-pressed={tool === 'rectangle'}
          onClick={() => {
            // Switching the persistent tool drops any running gesture.
            cancelDraft();
            setTool(tool === 'rectangle' ? 'select' : 'rectangle');
          }}
        >
          Rectangle
        </button>
        <button
          type="button"
          data-testid="tool-polygon"
          className={tool === 'polygon' ? 'tool active' : 'tool'}
          aria-pressed={tool === 'polygon'}
          onClick={() => {
            // Switching the persistent tool drops any running gesture.
            cancelDraft();
            setTool(tool === 'polygon' ? 'select' : 'polygon');
          }}
        >
          Polygon
        </button>
        <button
          type="button"
          data-testid="polygon-finish"
          className="tool"
          disabled={polygonDraft === null}
          onClick={commitPolygonDraft}
        >
          Finish
        </button>
        <button
          type="button"
          data-testid="tool-circle"
          className={tool === 'circle' ? 'tool active' : 'tool'}
          aria-pressed={tool === 'circle'}
          onClick={() => {
            // Switching the persistent tool drops any running gesture.
            cancelDraft();
            setTool(tool === 'circle' ? 'select' : 'circle');
          }}
        >
          Circle
        </button>
        <button
          type="button"
          data-testid="tool-pan"
          className={tool === 'pan' ? 'tool active' : 'tool'}
          aria-pressed={tool === 'pan'}
          onClick={() => {
            // Switching the persistent tool drops any running gesture.
            cancelDraft();
            setTool(tool === 'pan' ? 'select' : 'pan');
          }}
        >
          Pan
        </button>
        <button
          type="button"
          data-testid="history-undo"
          className="tool"
          disabled={!history.canUndo}
          onClick={() => {
            history.undo();
            // Slice F: the line's present is updated synchronously by
            // undo(); the React `present` state is NOT (it is still the old
            // snapshot in this render), so read the restored document from
            // the line. Clear the transient selection if the restored
            // document lacks the selected shape (no history entry is added
            // for the clear itself).
            const restored = history.line.getPresent();
            if (selectedShapeIn(restored, selectedId) === undefined) {
              setSelectedId(null);
            }
          }}
        >
          Undo
        </button>
        <button
          type="button"
          data-testid="history-redo"
          className="tool"
          disabled={!history.canRedo}
          onClick={() => {
            history.redo();
            // Slice F: same as Undo — read the restored document from the
            // line (the React `present` snapshot is stale in this render).
            const restored = history.line.getPresent();
            if (selectedShapeIn(restored, selectedId) === undefined) {
              setSelectedId(null);
            }
          }}
        >
          Redo
        </button>
        <button
          type="button"
          data-testid="view-fit"
          className="tool"
          onClick={fitView}
        >
          Fit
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
            if (e.evt.button === 0) beginGesture(e);
          }}
          onMouseMove={moveDraft}
          onMouseUp={finishDraft}
          onMouseLeave={leaveStage}
        >
          <Layer>
            {/* The single fitted group: background + shapes at native image
                coordinates, positioned/scaled by the fit transform. */}
            <Group x={transform.offsetX} y={transform.offsetY} scaleX={transform.scale} scaleY={transform.scale}>
              <Image image={fixture} width={FIXTURE_IMAGE_WIDTH} height={FIXTURE_IMAGE_HEIGHT} />
              {/* Committed shapes in shared document order (earlier =
                  underneath): every kind is rendered from the same filtered
                  `document.nodes` order. Each carries its native Konva id
                  (the document node's stable UUID) so Konva's hit result
                  identifies the shape (slice F). */}
              {document.nodes.map((node) =>
                node.kind === 'rectangle' && node.visible ? (
                  <FixtureRect
                    key={node.id}
                    id={node.id}
                    geometry={node.geometry}
                    fill={RECT_FILL}
                    stroke={RECT_STROKE}
                    strokeWidth={RECT_STROKE_WIDTH}
                    selected={node.id === selectedId}
                    draggable={canDragShape && node.id === selectedId}
                    onDragEnd={onShapeDragEnd(node.id)}
                  />
                ) : node.kind === 'circle' && node.visible ? (
                  <FixtureCircle
                    key={node.id}
                    id={node.id}
                    geometry={node.geometry}
                    fill={CIRCLE_FILL}
                    stroke={CIRCLE_STROKE}
                    strokeWidth={CIRCLE_STROKE_WIDTH}
                    selected={node.id === selectedId}
                    draggable={canDragShape && node.id === selectedId}
                    onDragEnd={onShapeDragEnd(node.id)}
                  />
                ) : node.kind === 'polygon' && node.visible ? (
                  <FixturePolygon
                    key={node.id}
                    id={node.id}
                    geometry={node.geometry}
                    fill={POLYGON_FILL}
                    stroke={POLYGON_STROKE}
                    strokeWidth={POLYGON_STROKE_WIDTH}
                    selected={node.id === selectedId}
                    draggable={canDragShape && node.id === selectedId}
                    onDragEnd={onShapeDragEnd(node.id)}
                  />
                ) : null,
              )}
              {/* Transient polygon draft: an OPEN line through the recorded
                  image-space vertices (never committed) plus a marker per
                  vertex. The vertices are the exact image coordinates the
                  commit will use (captured at each click through the view
                  current then). */}
              {polygonDraft !== null && polygonDraft.points.length > 0 ? (
                <>
                  {polygonDraft.points.length > 1 ? (
                    <KonvaLine
                      listening={false}
                      points={polygonDraft.points.flatMap((pt) => [pt.x, pt.y])}
                      stroke={POLYGON_STROKE}
                      strokeWidth={POLYGON_STROKE_WIDTH}
                      dash={[6, 4]}
                    />
                  ) : null}
                  {polygonDraft.points.map((pt, index) => (
                    <KonvaLine
                      key={`polygon-draft-vertex-${index}`}
                      listening={false}
                      points={[pt.x - 2, pt.y - 2, pt.x + 2, pt.y - 2, pt.x + 2, pt.y + 2, pt.x - 2, pt.y + 2]}
                      closed
                      fill={POLYGON_STROKE}
                    />
                  ))}
                </>
              ) : null}
              {/* Transient drag-draft preview (never committed). */}
              {draftGeometry !== null &&
                (tool === 'circle' ? (
                  <FixtureCircle
                    geometry={draftGeometry as CircleGeometry}
                    fill={CIRCLE_FILL}
                    stroke={CIRCLE_STROKE}
                    strokeWidth={CIRCLE_STROKE_WIDTH}
                    listening={false}
                    dash={[6, 4]}
                  />
                ) : (
                  <FixtureRect
                    geometry={draftGeometry as RectangleGeometry}
                    fill={RECT_FILL}
                    stroke={RECT_STROKE}
                    strokeWidth={RECT_STROKE_WIDTH}
                    listening={false}
                    dash={[6, 4]}
                  />
                ))}
            </Group>
            {/* Slice H/I: one Konva Transformer — a SIBLING of the fitted
                Group inside the same Layer. Its anchors render in STAGE
                coordinates (the Transformer applies its own, non-scaled
                transform), so the handles stay the same on-screen size at
                any zoom while the attached native shape is resized in
                local image units. It resizes the single selected
                RECTANGLE or CIRCLE: no rotation (rotateEnabled=false), no
                flips/mirrors (flipEnabled=false), and anchor hit regions
                exactly covering the native geometry (ignoreStroke — for a
                circle that box is [cx-r, cy-r] to [cx+r, cy+r], the same
                projection the rectangle path uses). Rectangles resize with
                all eight anchors and independent edges (keepRatio=false);
                a CIRCLE (slice I) uses keepRatio=true with CORNER-only
                anchors, so every handle drag is a uniform scale about the
                opposite (fixed) corner and the shape stays a circle. It is
                attached/detached imperatively (through the Stage/shape id)
                by the effect above, so `nodes` is never passed as a React
                prop. While a handle is dragged, Konva's native transform
                is the transient preview; `transformend` resets the
                node's position/scale and commits one bounded
                `updateShapeGeometry` (or shows a short status on
                rejection). */}
            {canResizeShape ? (
              <Transformer
                ref={transformerRef}
                rotateEnabled={false}
                flipEnabled={false}
                keepRatio={resizeIsCircle}
                ignoreStroke
                shouldOverdrawWholeArea={false}
                useSingleNodeRotation={false}
                enabledAnchors={
                  resizeIsCircle
                    ? ['top-left', 'top-right', 'bottom-left', 'bottom-right']
                    : undefined
                }
                onTransformEnd={onShapeTransformEnd}
                onMouseDown={(e) => {
                  // A Transformer anchor hit must NOT reach the Stage
                  // pointer-down handler: anchors carry an empty Konva id, so
                  // a bubbled press would run the Select hit-test and CLEAR
                  // the very shape being resized. The Transformer starts
                  // its own gesture from this press (and `transformend`
                  // fires with the attached shape as `evt.target`
                  // regardless).
                  e.cancelBubble = true;
                }}
              />
            ) : null}
          </Layer>
        </Stage>
        ) : (
          <div className="fixture-canvas-loading" aria-busy="true" />
        )}
      </div>
      <p className="fixture-status" role="status" aria-live="polite">
        Fixture: {rectangles.length} rectangle(s), {circles.length} circle(s), {polygons.length} polygon(s) in the document.
        {selectedNode !== undefined
          ? ` Selected: ${selectedNode.name} (${selectedNode.kind}).`
          : ''}
        {transform !== null && fitScale !== null
          ? ` Zoom ${Math.round((transform.scale / fitScale) * 100)}%.`
          : ''}
        {polygonDraft !== null
          ? ` Polygon in progress: ${polygonDraft.points.length} vertex/vertices (Enter or Finish commits, Escape cancels).`
          : hasDraft
            ? ' Drag in progress (Escape cancels).'
            : ''}
        {pan !== null ? ' Panning.' : ''}
        {spacePan ? ' Hold Space to pan.' : ''}
        {moveError !== null ? ` ${moveError}` : ''}
        {resizeError !== null ? ` ${resizeError}` : ''}
      </p>
      {/* Dev-fixture-only, read-only model output for e2e assertions. */}
      <output
        data-testid="fixture-model"
        className="fixture-model-output"
        aria-hidden="true"
      >
        {JSON.stringify(document)}
      </output>
      {/* Dev-fixture-only, read-only viewport output (current view
          transform + zoom%) so e2e tests can observe zoom/Fit without app
          globals. Like the model output: hidden, DEV-gated, never shipped. */}
      <output
        data-testid="fixture-viewport"
        className="fixture-model-output"
        aria-hidden="true"
      >
        {transform !== null && fitScale !== null
          ? JSON.stringify({
              scale: transform.scale,
              offsetX: transform.offsetX,
              offsetY: transform.offsetY,
              zoomPct: Math.round((transform.scale / fitScale) * 10000) / 100,
            })
          : ''}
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
