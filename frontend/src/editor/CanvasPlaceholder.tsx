import { Layer, Rect, Stage, Text } from 'react-konva';

/**
 * Scaffold canvas placeholder (WO-01).
 *
 * This is a *status*, not a tool: it renders an empty Konva stage to prove the
 * renderer dependency is installed, type-checked and bundled, and to give the
 * workspace a visible, honest placeholder. No drawing, selection, hit-testing,
 * zoom or pan behavior exists yet — that is WO-02. Nothing here writes to the
 * document model or the network.
 */
export const PLACEHOLDER_WIDTH = 640;
export const PLACEHOLDER_HEIGHT = 480;

export default function CanvasPlaceholder() {
  return (
    <div
      className="canvas-placeholder"
      role="img"
      aria-label="Canvas placeholder. The annotation editor is not implemented yet."
    >
      <Stage width={PLACEHOLDER_WIDTH} height={PLACEHOLDER_HEIGHT}>
        <Layer>
          <Rect
            x={0}
            y={0}
            width={PLACEHOLDER_WIDTH}
            height={PLACEHOLDER_HEIGHT}
            fill="#e5e7eb"
          />
          <Text
            x={PLACEHOLDER_WIDTH / 2}
            y={PLACEHOLDER_HEIGHT / 2}
            text="Canvas scaffold — editor ships in WO-02"
            fontSize={16}
            align="center"
            width={PLACEHOLDER_WIDTH - 32}
            fill="#374151"
          />
        </Layer>
      </Stage>
    </div>
  );
}
