import CanvasPlaceholder from './editor/CanvasPlaceholder';
import FixtureCanvas from './editor/FixtureCanvas';
import { isFixtureRequested } from './editor/fixtureImage';

/**
 * WO-01 workspace shell: header, canvas area and an honest status bar.
 * No tools, no persistence and no network calls exist yet.
 *
 * WO-02 slice A1 adds the dev-only fitted fixture: when the app is built in
 * DEV mode and the URL carries `?fixture=1`, the canvas area renders the
 * synthetic 640×480 local image fitted to the workspace instead of the
 * scaffold placeholder. Without the flag (and in production builds) the
 * normal scaffold render path is unchanged.
 */
export default function App() {
  const fixtureMode = isFixtureRequested();
  return (
    <div className="app">
      <header className="app-header">
        <h1>Image Annotation Prototype</h1>
        <p className="app-subtitle">
          {fixtureMode
            ? 'WO-02 dev fixture: fitted synthetic 640×480 image (display only, no tools).'
            : 'WO-01 scaffold: renderer-independent domain foundation. The canvas editor (WO-02), grouping (WO-03) and persistence (WO-04) are not implemented yet.'}
        </p>
      </header>
      <main className="workspace">
        {fixtureMode ? <FixtureCanvas /> : <CanvasPlaceholder />}
      </main>
      <footer className="status-bar" role="status">
        {fixtureMode
          ? 'Fixture mode: synthetic image fitted to view; no tools, no persistence, no network calls.'
          : 'Scaffold status: no tools, no persistence, no network calls.'}
      </footer>
    </div>
  );
}
