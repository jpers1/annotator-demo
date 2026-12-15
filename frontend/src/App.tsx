import CanvasPlaceholder from './editor/CanvasPlaceholder';
import FixtureCanvas from './editor/FixtureCanvas';
import { isFixtureRequested } from './editor/fixtureImage';

/**
 * WO-01 workspace shell: header, canvas area and an honest status bar.
 *
 * WO-02 slice A1 adds the dev-only fitted fixture: when the app is built in
 * DEV mode and the URL carries `?fixture=1`, the canvas area renders the
 * interactive WO-02 fixture editor (Select, Rectangle, Circle, Polygon,
 * Pan, Fit, Undo/Redo) over the synthetic 640×480 local image, fitted to the
 * workspace. Without the flag (and in production builds) the normal
 * scaffold render path is unchanged: a clearly labeled Konva placeholder,
 * no tools and no network calls.
 */
export default function App() {
  const fixtureMode = isFixtureRequested();
  return (
    <div className="app">
      <header className="app-header">
        <h1>Image Annotation Prototype</h1>
        <p className="app-subtitle">
          {fixtureMode
            ? 'Synthetic 640×480 image'
            : 'WO-01 scaffold: renderer-independent domain foundation, no tools and no network calls. Grouping (WO-03), persistence (WO-04) and deployment (WO-05/06) are not implemented yet. The canvas editor lives in the dev fixture (run `npm run dev` and open ?fixture=1).'}
        </p>
      </header>
      <main className="workspace">
        {fixtureMode ? <FixtureCanvas /> : <CanvasPlaceholder />}
      </main>
      {!fixtureMode && (
        <footer className="status-bar" role="status">
          Scaffold status: no tools, no persistence, no network calls.
        </footer>
      )}
    </div>
  );
}
